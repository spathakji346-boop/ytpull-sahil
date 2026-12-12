# ---------- build the frontend ----------
FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm install --ignore-scripts
COPY . .
RUN npm run build

# ---------- runtime ----------
FROM node:20-slim

# ffmpeg, python3, curl, unzip (needed for Deno & bgutil PO-token plugin)
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates curl unzip git \
 && rm -rf /var/lib/apt/lists/*

# Install Deno (required by latest yt-dlp to solve YouTube JS n-sig challenges)
RUN curl -fsSL https://deno.land/install.sh | DENO_INSTALL=/usr/local sh

# Always the newest yt-dlp nightly + bgutil PO-Token provider plugin
RUN curl -L https://github.com/yt-dlp/yt-dlp-nightly-builds/releases/latest/download/yt-dlp \
      -o /usr/local/bin/yt-dlp \
 && chmod a+rx /usr/local/bin/yt-dlp \
 && mkdir -p /etc/yt-dlp/plugins \
 && curl -L https://github.com/Brainicism/bgutil-ytdlp-pot-provider/releases/latest/download/bgutil-ytdlp-pot-provider.zip \
      -o /tmp/pot.zip \
 && unzip /tmp/pot.zip -d /etc/yt-dlp/plugins \
 && rm /tmp/pot.zip

# Install bgutil PO-Token HTTP server (generates tokens directly on Render's own IP)
RUN git clone --single-branch --branch 1.2.2 https://github.com/Brainicism/bgutil-ytdlp-pot-provider.git /opt/bgutil-pot \
 && cd /opt/bgutil-pot/server \
 && npm install \
 && npx tsc

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts
COPY --from=build /app/dist ./dist
COPY server.js ./

ENV PORT=8787
EXPOSE 8787

# Start PO-Token background server on port 4416 alongside Node server
CMD ["sh", "-c", "node /opt/bgutil-pot/server/build/main.js & exec node server.js"]
