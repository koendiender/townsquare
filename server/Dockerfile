# Live session (WebSocket) server for Townsquare.
# The frontend is served separately from GitHub Pages.
#
# Build (from the repository root):  docker build -t townsquare-server server
# Run behind a TLS proxy:            docker run -p 8080:8080 townsquare-server
# Run with your own certificates:    docker run -p 8080:8080 \
#   -v /path/to/cert.pem:/app/cert.pem:ro -v /path/to/key.pem:/app/key.pem:ro \
#   townsquare-server

FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=8080

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY index.js ./

USER node

EXPOSE 8080

CMD ["node", "index.js"]
