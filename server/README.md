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

This will open the backend server on `localhost:8081` and you
need to adjust your `/src/store/socket.js` file to connect to
the localhost backend.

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

### Docker

The server can also run in a container. The frontend is served
separately (e.g. from GitHub Pages), so the image only contains the backend.
Build it from the project root:

```shell
docker build -t townsquare-server server
```

**Behind a reverse proxy (recommended):** if no certificate is present, the
server speaks plain HTTP/WS, so let a proxy such as Caddy, Traefik or nginx
terminate TLS and forward to port 8080:

```shell
docker run -d --restart unless-stopped -p 8080:8080 townsquare-server
```

**With your own certificate:** mount `cert.pem` and `key.pem` into `/app` and
the server serves HTTPS/WSS itself. The container runs as the unprivileged
`node` user (uid 1000), so both files must be readable by that user:

```shell
docker run -d --restart unless-stopped -p 8080:8080 \
  -v /path/to/cert.pem:/app/cert.pem:ro \
  -v /path/to/key.pem:/app/key.pem:ro \
  townsquare-server
```

Environment variables: `PORT` (default `8080`), `CERT_FILE` and `KEY_FILE`
(default `cert.pem` / `key.pem`, relative to `/app`).
Requests to `/` return the Prometheus metrics.

Point the frontend at your server by changing `this._wss` in `/src/store/socket.js`
(use `wss://` — pages on GitHub Pages are served over HTTPS).

### Allowing access from different domains

Currently the backend server only accepts connections coming from
pages hosted on github.io or localhost. If you want to use your own
domain for the page, make sure to adjust the domain whitelist pattern
around line 15 in the `index.js`:

```ecmascript 6
  verifyClient: info =>
    !!info.origin.match(
      /^https?:\/\/([^.]+\.github\.io|localhost|live\.clocktower\.online|eddbra1nprivatetownsquare\.xyz)/i
    )
```
