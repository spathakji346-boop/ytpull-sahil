# --- build frontend ---
FROM node:20-bookworm-slim AS builder
WORKDIR /app
COPY package*.json ./
COPY scripts ./scripts
RUN npm install --legacy-peer-deps
COPY . .
RUN npm run build

# --- runtime ---
FROM node:20-bookworm-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    ffmpeg \
    python3 \
    && curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
    && chmod a+rx /usr/local/bin/yt-dlp \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY server.js ./

ENV NODE_ENV=production
EXPOSE 8787
CMD ["node", "server.js"]
