# 🎬 YTPull — Fast YouTube Downloader

**Paste a link → pick a quality → download.** One repo, one server, one URL.
Everything (website + download engine) runs from a single Node process.

**Created by Sahil Pathak** · Developer & Designer

---

## What you get

| Feature | Detail |
|---|---|
| Instant video preview | Paste a YouTube URL and the title, channel, views and thumbnail load by themselves |
| MP4 downloads | 144p → 2160p (whatever the video actually has) |
| MP3 downloads | 320 / 192 / 128 kbps |
| Live progress | Real byte counter + speed + cancel button |
| Mobile first | Built mobile-first, works great on phones |
| No accounts | No signup, no ads, no tracking |
| One deploy | Frontend + API live in the **same app**, no CORS problems |

**Tech:** React 19 + Vite + Tailwind CSS + Framer Motion (UI) · Node + Express + yt-dlp + ffmpeg (engine)

---

## Folder structure

```
ytpull/
├── src/                  # React frontend
│   ├── components/       # NavBar, Hero, ResultCard, Features, FAQ, Footer…
│   └── lib/              # api.ts (talks to backend), download.ts (progress download)
├── public/               # favicon
├── server.js             # Express API + serves the built frontend
├── scripts/get-ytdlp.js  # auto-installs yt-dlp on `npm install`
├── package.json          # everything in ONE package.json
├── Dockerfile            # ffmpeg + yt-dlp included
└── render.yaml           # one-click deploy config
```

---

## 1) Local pe chalao (2 minute)

```bash
npm install        # yt-dlp bhi khud download ho jayega agar system pe nahi hai
npm run build      # frontend build -> dist/
npm start          # http://localhost:8787
```

Browser me kholo: **http://localhost:8787**

Dev mode (code change pe hot reload):

```bash
# terminal 1
node server.js

# terminal 2
npm run dev        # http://localhost:5173 (API calls proxy ho jati hain)
```

---

## 2) GitHub pe daalo

```bash
git init
git add .
git commit -m "YTPull — created by Sahil Pathak"
git branch -M main
git remote add origin https://github.com/<your-username>/ytpull.git
git push -u origin main
```

> Ya phir GitHub par naya repo banao → **Add file → Upload files** → saari files drag karke commit kar do.

---

## 3) Live karo (free)

### ⚠️ Pehle ek zaroori baat

GitHub Pages **sirf static files** host karta hai. YouTube browser se direct download nahi hone deta
(CORS + signed URLs), isliye download karne ke liye ek chhota Node server chahiye.

👉 Isliye hosted link ke liye **Render** ya **Railway** use karo — wahi GitHub repo connect kar do,
wo automatic build + deploy kar denge aur tumhe `https://...onrender.com` jaisa link de denge.
Site aur API dono ek hi link pe chalenge. (GitHub Pages optional hai, sirf UI dikhane ke liye — download kaam nahi karega.)

### Option A — Render (sabse aasan, recommended)

1. [render.com](https://render.com) → GitHub se sign in
2. **New → Web Service** → apna `ytpull` repo select karo
3. Render `render.yaml` / `Dockerfile` khud padh lega. Agar manually bharna ho:
   - **Runtime:** Docker
   - **Plan:** Free
4. **Create Web Service** → 3-5 minute me link ready: `https://ytpull-xxxx.onrender.com`

> Free plan 15 min inactivity ke baad sleep karta hai — pehla load 30-50 sec le sakta hai. Paid plan me nahi hota.

### Option B — Railway

1. [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo**
2. Repo select karo. Railway Dockerfile detect kar lega (`ffmpeg` + `yt-dlp` dono included)
3. **Settings → Networking → Generate Domain** → link ready

### Option C — apna VPS (Docker)

```bash
git clone https://github.com/<your-username>/ytpull.git && cd ytpull
docker build -t ytpull .
docker run -d --name ytpull -p 8080:8787 --restart unless-stopped ytpull
# http://your-server-ip:8080
```

### Option D — apna VPS (bina Docker)

```bash
sudo apt install -y nodejs npm ffmpeg python3
sudo pip3 install -U yt-dlp       # ya: sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp && sudo chmod a+rx /usr/local/bin/yt-dlp
npm install && npm run build
PORT=80 npm start                 # pm2 se 24x7 chalao: pm2 start "npm start" --name ytpull
```

---

## API

| Endpoint | What it does |
|---|---|
| `GET /api/info?url=<YouTube link>` | title, thumbnail, duration, available resolutions |
| `GET /api/download?url=...&type=video&height=720` | streams an MP4 |
| `GET /api/download?url=...&type=audio&bitrate=192` | streams an MP3 |
| `GET /api/health` | ping (used by the ⚙️ settings panel) |

Files are cached for 2 hours, so downloading the same video twice is instant.

### Environment variables (all optional)

| Name | Default | Use |
|---|---|---|
| `PORT` | `8787` | server port |
| `YTDLP_PATH` | auto | custom yt-dlp binary path |
| `FFMPEG_PATH` | `ffmpeg` | custom ffmpeg path |
| `COOKIES_FILE` | — | path to `cookies.txt` (private / age-restricted videos) |
| `CACHE_DIR` | system temp | where finished files are cached |
| `ALLOWED_ORIGIN` | `*` | restrict CORS if frontend is hosted elsewhere |

---

## Troubleshooting

**"YouTube asked this server to verify it is not a bot"**
YouTube treats datacenter IPs suspiciously. The server already retries with a different player client,
but if it keeps happening, export your YouTube cookies with a browser extension and point the server at
the file:

```bash
COOKIES_FILE=./cookies.txt npm start          # local
```
```yaml
# Render dashboard → Environment
COOKIES_FILE=/etc/secrets/cookies.txt
```
(You can also drop the file in the repo root and set `COOKIES_FILE=./cookies.txt`.)
Never commit private cookies to a public repo.

**Video download hua lekin 720p se zyada nahi mila**
Server pe `ffmpeg` nahi hai. Docker/Render use karo (included hai) ya `apt install ffmpeg` karo.

**Render pe pehla request slow hai**
Free tier sleep karta hai. Warm rakhne ke liye paid plan ya self-host VPS use karo.

**Template ke liye alag backend URL**
Header ke ⚙️ icon pe click karo → URL daalo → Test → Save. Browser me save hota hai, rebuild ki zaroorat nahi.
(default = same site, jo normal case hai)

---

## License

MIT — free to use, modify and ship.

Built with a lot of ☕ by **Sahil Pathak**.
