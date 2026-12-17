## Live session server
This is the home of the NodeJS live session backend.
It allows a Storyteller and their player to communicate through
a Websocket interface with each other.

In order to run it, you need a recent NodeJS version (v20+) and a set
of SSL Certificate and Key files in order to run the socket through
a secured connection.

### Local setup

To run the backend locally, use the following commands from the project root:

```shell
npm install
cd server/
NODE_ENV=development node index.js
```

This will open the backend server on `localhost:8081`. Start the
frontend with `VUE_APP_WSS=ws://localhost:8081/ npm run serve` to connect to it.

### Live setup

Generate a `cert.pem` and `key.pem` file for the domain that your
live session backend will be available under, for example with [Let's Encrypt](https://letsencrypt.org/).
Copy or symlink these 2 files into your `server/` folder and then run
the following commands from the project root:

```shell
npm install
cd server/
node index.js
```

This will make the backend server available at your domain on port 8080.
If you want to have it automatically recover on crash or server restart,
you could use [pm2](https://pm2.keymetrics.io/) with the provided `ecosystem.config.js`

### Docker (frontend + server in one container)

The `Dockerfile` in the project root builds the frontend and bundles it with
this server, so a single container serves the Town Square page and the live
session WebSocket on the same port. Build it from the project root:

```shell
docker build -t townsquare .
```

**Behind a reverse proxy (recommended):** if no certificate is present, the
server speaks plain HTTP/WS, so let a proxy such as Caddy, Traefik or nginx
terminate TLS and forward to port 8080 (make sure it forwards WebSocket upgrades):

```shell
docker run -d --restart unless-stopped -p 8080:8080 townsquare
```

**With your own certificate:** mount `cert.pem` and `key.pem` into `/app` and
the server serves HTTPS/WSS itself. The container runs as the unprivileged
`node` user (uid 1000), so both files must be readable by that user:

```shell
docker run -d --restart unless-stopped -p 8080:8080 \
  -v /path/to/cert.pem:/app/cert.pem:ro \
  -v /path/to/key.pem:/app/key.pem:ro \
  townsquare
```

Environment variables: `PORT` (default `8080`), `CERT_FILE` and `KEY_FILE`
(default `cert.pem` / `key.pem`, relative to `/app`) and `STATIC_DIR`
(the built frontend, `/app/public` in the image).
Prometheus metrics are available at `/metrics`.

The page connects to the live session server on the host it was loaded from,
so no configuration is needed. To build a frontend that talks to another
server instead, pass `--build-arg VUE_APP_WSS=wss://example.com/`.

### Voice and video (STUN / TURN)

Voice chat and webcams connect the browsers directly to each other with
WebRTC. The server relays the connection setup over the WebSocket (`rtc`
messages, stamped with the sender's id) and tells the browsers which STUN and
TURN servers to use at `/rtc-config`.

By default, Google's public STUN servers are used. That works for most home
connections, but players behind strict (corporate or mobile carrier) firewalls
need a TURN server, for example [coturn](https://github.com/coturn/coturn).
Configure it with environment variables:

- `STUN_URLS`: comma-separated STUN URLs (default: Google's STUN servers)
- `TURN_URLS`: comma-separated TURN URLs, e.g.
  `turn:turn.example.com:3478,turns:turn.example.com:5349`
- either `TURN_SECRET`, the shared secret of coturn's `use-auth-secret`
  option (short-lived credentials are generated for each browser, valid for
  `TURN_TTL` seconds, default 12 hours),
- or a fixed `TURN_USERNAME` and `TURN_CREDENTIAL`.

```shell
docker run -d -p 8080:8080 \
  -e TURN_URLS=turn:turn.example.com:3478 \
  -e TURN_SECRET=your-coturn-secret \
  townsquare
```

A frontend that is hosted elsewhere fetches `/rtc-config` from its live session
server. You can also build the ICE servers into the frontend instead with
`VUE_APP_ICE_SERVERS` (a JSON array of `RTCIceServer` objects).

### Running without Docker

Run `npm run build` in the project root, then start the server as described
under "Live setup": it serves the `dist/` folder automatically when it exists.
Without a built frontend the server only provides the WebSocket and metrics,
as before (the metrics are then returned on every path).

### Allowing access from different domains

The backend server accepts connections from the page it serves itself
(same host), and from pages hosted on github.io or localhost. If you want to use your own
domain for the page, make sure to adjust the domain whitelist pattern
in `index.js`:

```ecmascript 6
  verifyClient: info =>
    !!info.origin.match(
      /^https?:\/\/([^.]+\.github\.io|localhost|live\.clocktower\.online|eddbra1nprivatetownsquare\.xyz)/i
    )
```
