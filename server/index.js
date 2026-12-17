const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const WebSocket = require("ws");
const client = require("@prometheus-io/client");

// Create a Registry which registers the metrics
const register = new client.Registry();
// Add a default label which is added to all metrics
register.setDefaultLabels({
  app: "clocktower-online"
});

const PING_INTERVAL = 30000; // 30 seconds
// voice / video signaling and chat ("rtc" messages) come in bursts while
// peer connections are negotiated, so they have their own, higher limit
const RTC_RATE_LIMIT = 60; // messages per second, averaged over PING_INTERVAL
const RTC_MAX_SIZE = 64 * 1024; // bytes per rtc message

// STUN / TURN servers handed to the browsers for voice and video, see README
const STUN_URLS = (
  process.env.STUN_URLS ||
  "stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302"
)
  .split(",")
  .map(url => url.trim())
  .filter(Boolean);
const TURN_URLS = (process.env.TURN_URLS || "")
  .split(",")
  .map(url => url.trim())
  .filter(Boolean);
const TURN_USERNAME = process.env.TURN_USERNAME || "";
const TURN_CREDENTIAL = process.env.TURN_CREDENTIAL || "";
const TURN_SECRET = process.env.TURN_SECRET || "";
const TURN_TTL = parseInt(process.env.TURN_TTL, 10) || 12 * 60 * 60;

const PORT = parseInt(process.env.PORT, 10) || 8080;
const CERT_FILE = process.env.CERT_FILE || "cert.pem";
const KEY_FILE = process.env.KEY_FILE || "key.pem";
// directory with the built frontend (output of `npm run build`)
const STATIC_DIR = path.resolve(
  process.env.STATIC_DIR || path.join(__dirname, "..", "dist")
);
const serveStatic = fs.existsSync(path.join(STATIC_DIR, "index.html"));

// serve TLS directly when a certificate is present, otherwise fall back to
// plain HTTP (e.g. when running in a container behind a TLS-terminating proxy)
const useTls = fs.existsSync(CERT_FILE) && fs.existsSync(KEY_FILE);
const server = useTls
  ? https.createServer({
      cert: fs.readFileSync(CERT_FILE),
      key: fs.readFileSync(KEY_FILE)
    })
  : http.createServer();
const wss = new WebSocket.Server({
  ...(process.env.NODE_ENV === "development" ? { port: 8081 } : { server }),
  verifyClient: info =>
    !!info.origin &&
    (isSameOrigin(info.origin, info.req.headers.host) ||
      !!info.origin.match(
        /^https?:\/\/([^.]+\.github\.io|localhost|clocktower\.online|eddbra1nprivatetownsquare\.xyz)/i
      ))
});

// the bundled frontend connects from the same host that serves it
function isSameOrigin(origin, host) {
  try {
    return !!host && new URL(origin).host === host.toLowerCase();
  } catch {
    return false;
  }
}

function noop() {}

// calculate latency on heartbeat
function heartbeat() {
  this.latency = Math.round((new Date().getTime() - this.pingStart) / 2);
  this.counter = 0;
  this.rtcCounter = 0;
  this.isAlive = true;
}

// map of channels currently in use
const channels = {};
// public game listings by channel, set by the host
const listings = {};
// player ids the host removed from a channel
const bans = {};
const MAX_LISTING_TEXT = 60;

const cleanText = (value, max = MAX_LISTING_TEXT) =>
  Array.from(String(value || ""))
    .filter(char => char.charCodeAt(0) >= 32)
    .join("")
    .substr(0, max);

/**
 * Store or remove the public listing of a channel. Only the host sends these.
 */
function updateListing(ws, data) {
  let listing;
  try {
    listing = JSON.parse(data)[1];
  } catch {
    return;
  }
  if (!listing || typeof listing !== "object" || !listing.isPublic) {
    delete listings[ws.channel];
    return;
  }
  const number = value => Math.max(0, Math.min(parseInt(value, 10) || 0, 99));
  listings[ws.channel] = {
    channel: ws.channel,
    name: cleanText(listing.name) || ws.channel,
    edition: cleanText(listing.edition),
    phase: cleanText(listing.phase, 20),
    seats: number(listing.seats),
    seated: number(listing.seated),
    hasVoice: !!listing.hasVoice,
    updatedAt: Date.now()
  };
}

/**
 * The host removes a participant: close their connections and keep them out
 * of this channel until it closes.
 */
function kick(ws, data) {
  let playerId;
  try {
    playerId = String(JSON.parse(data)[1] || "").toLocaleLowerCase();
  } catch {
    return;
  }
  if (!playerId || playerId === "host") return;
  if (!bans[ws.channel]) bans[ws.channel] = new Set();
  bans[ws.channel].add(playerId);
  channels[ws.channel].forEach(client => {
    if (client.playerId === playerId && client.readyState === WebSocket.OPEN) {
      client.close(1000, "The Storyteller removed you from this session.");
    }
  });
}

/**
 * The public sessions with how many people are connected.
 */
function publicSessions() {
  return Object.values(listings)
    .filter(listing => channels[listing.channel])
    .map(listing => ({
      ...listing,
      connected: channels[listing.channel].filter(
        client => client.readyState === WebSocket.OPEN
      ).length
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * ICE servers for WebRTC. With TURN_SECRET, short-lived TURN credentials are
 * generated (coturn "use-auth-secret" / TURN REST API).
 */
function getIceServers() {
  const iceServers = [];
  if (STUN_URLS.length) {
    iceServers.push({ urls: STUN_URLS });
  }
  if (TURN_URLS.length) {
    if (TURN_SECRET) {
      const username = `${Math.floor(Date.now() / 1000) + TURN_TTL}:townsquare`;
      const credential = crypto
        .createHmac("sha1", TURN_SECRET)
        .update(username)
        .digest("base64");
      iceServers.push({ urls: TURN_URLS, username, credential });
    } else {
      iceServers.push({
        urls: TURN_URLS,
        ...(TURN_USERNAME
          ? { username: TURN_USERNAME, credential: TURN_CREDENTIAL }
          : {})
      });
    }
  }
  return iceServers;
}

/**
 * Relay a voice / chat message to one participant (or "*" for everyone in
 * the channel), stamped with the sender's id so it can't be forged.
 */
function relayRtc(ws, data) {
  if (data.length > RTC_MAX_SIZE) return;
  let payload;
  try {
    payload = JSON.parse(data)[1];
  } catch (e) {
    console.log("error parsing rtc message JSON", e);
    return;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return;
  }
  const to = String(payload.to || "").toLocaleLowerCase();
  if (!to) return;
  payload.from = ws.playerId;
  const message = JSON.stringify(["rtc", payload]);
  channels[ws.channel].forEach(function each(client) {
    if (
      client !== ws &&
      client.readyState === WebSocket.OPEN &&
      (to === "*" || client.playerId === to)
    ) {
      client.send(message);
      metrics.messages_outgoing.inc();
    }
  });
}

// metrics
const metrics = {
  players_concurrent: new client.Gauge({
    name: "players_concurrent",
    help: "Concurrent Players",
    collect() {
      this.set(wss.clients.size);
    }
  }),
  channels_concurrent: new client.Gauge({
    name: "channels_concurrent",
    help: "Concurrent Channels",
    collect() {
      this.set(Object.keys(channels).length);
    }
  }),
  channels_list: new client.Gauge({
    name: "channel_players",
    help: "Players in each channel",
    labelNames: ["name"],
    collect() {
      for (let channel in channels) {
        this.set(
          { name: channel },
          channels[channel].filter(
            ws =>
              ws &&
              (ws.readyState === WebSocket.OPEN ||
                ws.readyState === WebSocket.CONNECTING)
          ).length
        );
      }
    }
  }),
  messages_incoming: new client.Counter({
    name: "messages_incoming",
    help: "Incoming messages"
  }),
  messages_outgoing: new client.Counter({
    name: "messages_outgoing",
    help: "Outgoing messages"
  }),
  connection_terminated_host: new client.Counter({
    name: "connection_terminated_host",
    help: "Terminated connection due to host already present"
  }),
  connection_terminated_spam: new client.Counter({
    name: "connection_terminated_spam",
    help: "Terminated connection due to message spam"
  }),
  connection_terminated_timeout: new client.Counter({
    name: "connection_terminated_timeout",
    help: "Terminated connection due to timeout"
  })
};

// register metrics
for (let metric in metrics) {
  register.registerMetric(metrics[metric]);
}

// a new client connects
wss.on("connection", function connection(ws, req) {
  // url pattern: clocktower.online/<channel>/<playerId|host>
  const url = req.url.toLocaleLowerCase().split("/");
  ws.playerId = url.pop();
  ws.channel = url.pop();
  // check for another host on this channel
  if (
    ws.playerId === "host" &&
    channels[ws.channel] &&
    channels[ws.channel].some(
      client =>
        client !== ws &&
        client.readyState === WebSocket.OPEN &&
        client.playerId === "host"
    )
  ) {
    console.log(ws.channel, "duplicate host");
    ws.close(1000, `The channel "${ws.channel}" already has a host`);
    metrics.connection_terminated_host.inc();
    return;
  }
  // players the host removed can't come back
  if (bans[ws.channel] && bans[ws.channel].has(ws.playerId)) {
    ws.close(1000, "The Storyteller removed you from this session.");
    return;
  }
  ws.isAlive = true;
  ws.pingStart = new Date().getTime();
  ws.counter = 0;
  ws.rtcCounter = 0;
  // add channel to list
  if (!channels[ws.channel]) {
    channels[ws.channel] = [];
  }
  channels[ws.channel].push(ws);
  // start ping pong
  ws.ping(noop);
  ws.on("pong", heartbeat);
  // tell everyone in the channel when a participant is gone for good,
  // so they can drop voice connections and private conversations
  ws.on("close", function close() {
    const channel = channels[ws.channel];
    if (!channel) return;
    const index = channel.indexOf(ws);
    if (index >= 0) channel.splice(index, 1);
    // the session is no longer listed once its host is gone
    if (ws.playerId === "host") delete listings[ws.channel];
    const stillConnected = channel.some(
      client =>
        client.playerId === ws.playerId && client.readyState === WebSocket.OPEN
    );
    if (stillConnected) return;
    const message = JSON.stringify([
      "rtc",
      { type: "leave", from: ws.playerId, to: "*" }
    ]);
    channel.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
        metrics.messages_outgoing.inc();
      }
    });
  });
  // handle message
  ws.on("message", function incoming(rawData) {
    // ws v8 delivers messages as Buffers
    const data = rawData.toString();
    metrics.messages_incoming.inc();
    // voice / video signaling and chat
    if (data.startsWith('["rtc",')) {
      ws.rtcCounter++;
      if (ws.rtcCounter > (RTC_RATE_LIMIT * PING_INTERVAL) / 1000) {
        console.log(ws.channel, "disconnecting user due to rtc spam");
        ws.close(
          1000,
          "Your app seems to be malfunctioning, please clear your browser cache."
        );
        metrics.connection_terminated_spam.inc();
        return;
      }
      relayRtc(ws, data);
      return;
    }
    // check rate limit (max 5msg/second)
    ws.counter++;
    if (ws.counter > (5 * PING_INTERVAL) / 1000) {
      console.log(ws.channel, "disconnecting user due to spam");
      ws.close(
        1000,
        "Your app seems to be malfunctioning, please clear your browser cache."
      );
      metrics.connection_terminated_spam.inc();
      return;
    }
    const messageType = data
      .toLocaleLowerCase()
      .substring(1)
      .split(",", 1)
      .pop();
    switch (messageType) {
      case '"listing"':
        if (ws.playerId === "host") updateListing(ws, data);
        break;
      case '"kick"':
        if (ws.playerId === "host") kick(ws, data);
        break;
      case '"ping"':
        // ping messages will only be sent host -> all or all -> host
        channels[ws.channel].forEach(function each(client) {
          if (
            client !== ws &&
            client.readyState === WebSocket.OPEN &&
            (ws.playerId === "host" || client.playerId === "host")
          ) {
            client.send(
              data.replace(/latency/, (client.latency || 0) + (ws.latency || 0))
            );
            metrics.messages_outgoing.inc();
          }
        });
        break;
      case '"direct"':
        // handle "direct" messages differently
        console.log(
          new Date(),
          wss.clients.size,
          ws.channel,
          ws.playerId,
          data
        );
        try {
          const dataToPlayer = JSON.parse(data)[1];
          channels[ws.channel].forEach(function each(client) {
            if (
              client !== ws &&
              client.readyState === WebSocket.OPEN &&
              dataToPlayer[client.playerId]
            ) {
              client.send(JSON.stringify(dataToPlayer[client.playerId]));
              metrics.messages_outgoing.inc();
            }
          });
        } catch (e) {
          console.log("error parsing direct message JSON", e);
        }
        break;
      default:
        // all other messages
        console.log(
          new Date(),
          wss.clients.size,
          ws.channel,
          ws.playerId,
          data
        );
        channels[ws.channel].forEach(function each(client) {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(data);
            metrics.messages_outgoing.inc();
          }
        });
        break;
    }
  });
});

// start ping interval timer
const interval = setInterval(function ping() {
  // ping each client
  wss.clients.forEach(function each(ws) {
    if (ws.isAlive === false) {
      metrics.connection_terminated_timeout.inc();
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.pingStart = new Date().getTime();
    ws.ping(noop);
  });
  // clean up empty channels
  for (let channel in channels) {
    if (
      !channels[channel].length ||
      !channels[channel].some(
        ws =>
          ws &&
          (ws.readyState === WebSocket.OPEN ||
            ws.readyState === WebSocket.CONNECTING)
      )
    ) {
      metrics.channels_list.remove({ name: channel });
      delete channels[channel];
      delete listings[channel];
      delete bans[channel];
    }
  }
}, PING_INTERVAL);

// handle server shutdown
wss.on("close", function close() {
  clearInterval(interval);
});

// prod mode with stats API
if (process.env.NODE_ENV !== "development") {
  console.log(
    `server starting on port ${PORT} (${useTls ? "https/wss" : "http/ws"})`
  );
  if (serveStatic) {
    console.log(`serving frontend from ${STATIC_DIR}`);
  }
  server.listen(PORT);
  server.on("request", (req, res) => {
    const pathname = decodeURIComponentSafe(
      new URL(req.url, "http://localhost").pathname
    );
    // STUN / TURN configuration for voice and video
    if (pathname === "/rtc-config") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*"
      });
      res.end(JSON.stringify({ iceServers: getIceServers() }));
      return;
    }
    // public games that can be joined
    if (pathname === "/sessions") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*"
      });
      res.end(JSON.stringify(publicSessions()));
      return;
    }
    // without a bundled frontend, metrics stay available on every path
    if (pathname === "/metrics" || !serveStatic) {
      res.setHeader("Content-Type", register.contentType);
      register.metrics().then(out => res.end(out));
      return;
    }
    handleStatic(req, res, pathname);
  });
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".eot": "application/vnd.ms-fontobject"
};

function decodeURIComponentSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// serve a file from the built frontend, falling back to index.html
function handleStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end();
    return;
  }
  let file = path.join(STATIC_DIR, path.normalize(pathname));
  // never serve anything outside of the static directory
  if (file !== STATIC_DIR && !file.startsWith(STATIC_DIR + path.sep)) {
    res.writeHead(403);
    res.end();
    return;
  }
  fs.stat(file, (err, stats) => {
    if (!err && stats.isDirectory()) {
      file = path.join(file, "index.html");
    } else if (err) {
      // unknown paths load the app itself
      file = path.join(STATIC_DIR, "index.html");
    }
    fs.stat(file, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(file).toLowerCase();
      // the vue build fingerprints its assets, so they can be cached forever
      const relative = path.relative(STATIC_DIR, file);
      const immutable = /^(js|css|img|fonts|media)[\\/]/.test(relative);
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Content-Length": stats.size,
        "Cache-Control": immutable
          ? "public, max-age=31536000, immutable"
          : "no-cache"
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(file).pipe(res);
    });
  });
}

// shut down cleanly when the process is stopped (e.g. by Docker)
function shutdown(signal) {
  console.log(`received ${signal}, shutting down`);
  wss.clients.forEach(ws => ws.close(1001, "Server shutting down"));
  wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
