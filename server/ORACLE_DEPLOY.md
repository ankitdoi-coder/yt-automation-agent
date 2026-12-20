# Deploying ExamIQ Studio Server on 1 GB RAM Oracle Cloud VM

This guide deploys the Node.js backend (`server/index.js`) on an Ubuntu/Debian Oracle Cloud Always Free (1 GB RAM) instance so your API keys stay on the server and video rendering runs safely in a 1-at-a-time queue.

## 1. Add 2 GB Swap (Essential for 1 GB RAM)
```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

## 2. Install Node.js 20, FFmpeg & PM2
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs ffmpeg fonts-noto-core fonts-noto-extra
sudo npm install -g pm2
```
*(Installing `fonts-noto-core` / `fonts-noto-extra` ensures Devanagari Hindi text renders crisply in `sharp` SVG slides.)*

## 3. Clone & Install Dependencies
```bash
git clone https://github.com/ankitdoi-coder/yt-automation-agent.git
cd yt-automation-agent
npm install --omit=dev
```

## 4. Configure `.env`
Create `.env` in the repo root (`yt-automation-agent/.env`):
```env
PORT=3001
APP_API_TOKEN=change-this-to-a-long-random-secret

# AI Providers (add at least one)
GEMINI_API_KEY=...
NVIDIA_NIM_API_KEY=...
GROQ_API_KEY=...
OPENROUTER_API_KEY=...

# Publishing (optional, enable whichever platforms you use)
YOUTUBE_CLIENT_ID=...
YOUTUBE_CLIENT_SECRET=...
YOUTUBE_REFRESH_TOKEN=...
ZERNIO_API_KEY=...
FB_PAGE_ID=...
FB_PAGE_ACCESS_TOKEN=...
```

## 5. Open Port 3001 in Oracle Cloud & Firewall
1. In **Oracle Cloud Console -> VCN -> Security List -> Ingress Rules**, add TCP port `3001` from `0.0.0.0/0` (or put Nginx/Caddy HTTPS reverse proxy in front of port `3001`).
2. On the VM:
```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 3001 -j ACCEPT
sudo netfilter-persistent save
```

## 6. Start with PM2
```bash
pm2 start server/ecosystem.config.js
pm2 save
pm2 startup
```

## 7. Connect the Android App
1. Open **ExamIQ Studio** on your phone -> **Settings** tab.
2. Under **Backend Server**, enter:
   - **Server URL**: `http://<YOUR_ORACLE_PUBLIC_IP>:3001` (or `https://api.yourdomain.com`)
   - **API Token**: the `APP_API_TOKEN` from your `.env`
3. Tap **Test Connection** — it should show `Connected` with free RAM & queue status.
