# ---------- build the frontend ----------
FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm install --ignore-scripts
COPY . .
RUN npm run build

# ---------- runtime ----------
FROM node:20-slim

# ffmpeg  -> merges 1080p/4K video+audio, converts to mp3
# python3 -> yt-dlp's optional extras
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

# always the newest yt-dlp (YouTube changes things weekly)
RUN curl -L https://github.com/yt-dlp/yt-dlp-nightly-builds/releases/latest/download/yt-dlp \
      -o /usr/local/bin/yt-dlp \
 && chmod a+rx /usr/local/bin/yt-dlp

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts
COPY --from=build /app/dist ./dist
COPY server.js ./

ENV PORT=8787
EXPOSE 8787
CMD ["node", "server.js"]
