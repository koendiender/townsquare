# Townsquare: the frontend and the live session (WebSocket) server in one image.
#
# Build:                       docker build -t townsquare .
# Run behind a TLS proxy:      docker run -p 8080:8080 townsquare
# Run with your own certificates:
#   docker run -p 8080:8080 \
#     -v /path/to/cert.pem:/app/cert.pem:ro -v /path/to/key.pem:/app/key.pem:ro \
#     townsquare

# --- build the frontend ---
FROM node:26-alpine AS frontend

WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY vue.config.js ./
COPY public ./public
COPY src ./src
# optional: point the frontend at a different live session server
ARG VUE_APP_WSS=""
ENV VUE_APP_WSS=$VUE_APP_WSS
RUN npm run build

# --- runtime: server + built frontend ---
FROM node:26-alpine

ENV NODE_ENV=production \
    PORT=8080 \
    STATIC_DIR=/app/public

WORKDIR /app

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY server/index.js ./
COPY --from=frontend /build/dist ./public

USER node

EXPOSE 8080

CMD ["node", "index.js"]
