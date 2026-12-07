# DhakaFlix Add-on for Stremio (by Al Amin)

A self-hosted Stremio add-on (**DhakaFlix Bridge v2.1.4**) that lets you browse and stream movies and TV series directly from DhakaFlix BDIX servers inside Stremio — including matching streams on regular Stremio / IMDb movie and series pages.

---

## Included Sources & Catalogs

- **Movies:** `http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/`
- **TV & WEB Series:** `http://172.16.50.12/DHAKA-FLIX-12/TV-WEB-Series/`
- **Extra Categories (`http://172.16.50.14/DHAKA-FLIX-14/`):**
  - Animation Movies
  - Animation Movies (1080p)
  - English Movies (1080p)
  - Hindi Movies
  - IMDb Top-250 Movies
  - Korean TV & WEB Series
  - South Indian Movies

---

## Two Ways to Use This Add-on

1. **[Option 1: Host on Your Own PC (Windows / macOS / Linux)](#option-1-full-installation-guide-local-pc)** — Follow the step-by-step guide below (includes Node.js setup, Stremio setup, and Windows auto-start with Stremio).
2. **[Option 2: Host on a BDIX VPS Server (Easiest for All Devices)](#option-2-host-on-a-bdix-vps-server-no-local-setup-required)** — Skip all local PC setup and `stremio-dhakaflix.vbs` steps! Host the add-on once on a BDIX VPS and install it directly in Stremio from anywhere.

---

## Option 1: Full Installation Guide (Local PC)

### Prerequisites

- **Operating System:** Windows 10/11 (or macOS / Linux)
- **Network:** Your computer must be connected to an ISP/BDIX network that can open the DhakaFlix URLs in a browser (`172.16.50.7`, `172.16.50.12`, `172.16.50.14`).

---

### Step 1: Install Node.js

This add-on runs on Node.js (version **18.17 or newer** is required).

1. Go to the official Node.js website: https://nodejs.org/
2. Download and run the **LTS (Long Term Support)** installer for your OS.
3. Follow the installer prompts (keep the default options checked, including *"Add to PATH"*).
4. After installation, open **Command Prompt** (`cmd`) or **PowerShell** and verify Node.js is installed:
   ```bat
   node -v
   npm -v
   ```
   Both commands should print version numbers (e.g., `v20.x.x` or `v22.x.x`).

---

### Step 2: Download the Add-on

Choose either method below:

**Method A — Download ZIP (Easiest):**
1. On this GitHub repository page, click the green **`<> Code`** button and select **Download ZIP**.
2. Extract the ZIP file to a permanent folder on your PC (for example: `C:\DhakaFlix-Addon` or `D:\DhakaFlix-Addon`).
   > **Tip:** Avoid leaving it in `Downloads` or `Temp` if you plan to use the Windows auto-start script later.

**Method B — Clone with Git:**
```bat
git clone https://github.com/4l4m19-exe/Dhaka-Flix-Addon-s-for-Stremio-by-Al-Amin.git
cd Dhaka-Flix-Addon-s-for-Stremio-by-Al-Amin
```

---

### Step 3: Configure and Install Dependencies

1. Open the add-on folder in **File Explorer**.
2. Click the address bar at the top, type `cmd`, and press **Enter** to open Command Prompt in that folder.
3. Run the following commands one by one:

   **On Windows:**
   ```bat
   copy .env.example .env
   npm install
   npm run check
   ```

   **On macOS / Linux:**
   ```bash
   cp .env.example .env
   npm install
   npm run check
   ```

---

### Step 4: Start the Add-on Server

In the same terminal window, run:
```bat
npm start
```

You should see output like:
```text
DhakaFlix Bridge v2.1.4 listening on http://0.0.0.0:7000
```

To verify it is working, open your browser and visit:
```text
http://127.0.0.1:7000/manifest.json
```
If you see JSON text starting with `"id":"com.mhthe1.dhakaflix.bridge"`, the add-on server is running properly!

> **Note:** Keep this terminal open while using Stremio — or follow the **[Auto-Start with Stremio on Windows](#step-7-auto-start-with-stremio-on-windows-optional-but-recommended)** section below so it runs silently in the background whenever Stremio is open.

---

### Step 5: Install Stremio

If you don't already have Stremio installed:

1. Go to https://www.stremio.com/downloads
2. Download **Stremio** for Windows (or your OS) and run the installer.
3. Launch Stremio and sign in (or create a free Stremio account).

---

### Step 6: Add the DhakaFlix Add-on to Stremio

1. Make sure the add-on server is running (`npm start`).
2. Open **Stremio**.
3. Click the **Addons** tab (the puzzle piece icon on the left sidebar).
4. Click **`+ Add Addon`** (top right) or click the addon search/URL input bar.
5. Paste the manifest URL:
   - **On the same PC:**
     ```text
     http://127.0.0.1:7000/manifest.json
     ```
   - **On another device on your same Wi-Fi/LAN (Phone, Smart TV, etc.):**
     Find your PC's local IPv4 address by running `ipconfig` in Command Prompt, then use:
     ```text
     http://<YOUR-PC-LAN-IP>:7000/manifest.json
     ```
     *(If another device on your LAN cannot connect, allow inbound TCP port `7000` in Windows Defender Firewall for your Private network.)*
6. Press **Enter** and click **Install**.

You will now see **DhakaFlix** catalogs under **Discover** and DhakaFlix stream links on regular Stremio movie/series pages!

---

### Step 7: Auto-Start with Stremio on Windows (Optional, but Recommended)

Included in this repository is [`stremio-dhakaflix.vbs`](stremio-dhakaflix.vbs), a silent background script for Windows. It monitors Stremio (`stremio-shell-ng.exe`):
- When you **open Stremio**, it automatically starts the DhakaFlix add-on in the background (no visible terminal window).
- When you **close Stremio**, it automatically stops the add-on server.

#### 1. Update the Add-on Folder Location inside `stremio-dhakaflix.vbs` (Required!)

The `.vbs` file contains a hardcoded folder path that **must match the exact location where your add-on folder is saved**.

1. Right-click `stremio-dhakaflix.vbs` and choose **Edit** (or **Open with -> Notepad**).
2. Look for line 15:
   ```vbscript
   objProcess.Create "cmd.exe /c npm start", "D:\Others\Works\Self\Dhakaflix Addons", objStartup, addonPID
   ```
3. Replace `"D:\Others\Works\Self\Dhakaflix Addons"` with the **exact full path** to your add-on folder. For example, if you placed it in `C:\DhakaFlix-Addon`, change it to:
   ```vbscript
   objProcess.Create "cmd.exe /c npm start", "C:\DhakaFlix-Addon", objStartup, addonPID
   ```
4. Save and close the file (`Ctrl + S`).

#### 2. Add `stremio-dhakaflix.vbs` to Windows Startup (`shell:startup`)

1. Press **`Win + R`** on your keyboard to open the **Run** dialog.
2. Type the following and press **Enter**:
   ```text
   shell:startup
   ```
   This opens your Windows Startup folder.
3. Copy your edited `stremio-dhakaflix.vbs` file (or paste a shortcut to it) into this Startup folder.

#### 3. Open It Once for the First Time (Important!)

Adding the script to `shell:startup` makes Windows launch it automatically every time you restart or log in to Windows — **it does not run automatically until you either restart your PC or open it manually for the first time**.

- **Double-click `stremio-dhakaflix.vbs` once** right after placing it in `shell:startup` (nothing visible will pop up because it runs silently in the background).
- Now whenever you open Stremio, the DhakaFlix add-on will automatically start, and when you close Stremio, it will automatically stop. On every future PC restart, Windows will start the watcher automatically!

> **Note:** If you ever need to stop the background watcher script manually, open Task Manager (`Ctrl + Shift + Esc`) and end the `Microsoft Windows Based Script Host` (`wscript.exe`) process.

---

## Option 2: Host on a BDIX VPS Server (No Local Setup Required)

If you have a **BDIX VPS server** that can access the DhakaFlix servers, you can simply host this add-on on your VPS instead of your local PC!

**Why host on a BDIX VPS?**
- You **do not** need to install Node.js on your personal computer.
- You **do not** need to keep your PC turned on or set up `stremio-dhakaflix.vbs` / `shell:startup`.
- You can **directly install the add-on in Stremio** on any of your devices (PC, Android, Android TV, iOS, etc.) using your VPS URL.

### Quick BDIX VPS Deployment

1. SSH into your BDIX VPS and install Node.js 18.17+ (and optionally `pm2` to keep it running 24/7).
2. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/4l4m19-exe/Dhaka-Flix-Addon-s-for-Stremio-by-Al-Amin.git
   cd Dhaka-Flix-Addon-s-for-Stremio-by-Al-Amin
   cp .env.example .env
   npm install
   ```
3. Start the server (using `pm2` so it stays running in the background and survives reboots):
   ```bash
   npm install -g pm2
   pm2 start src/server.js --name dhakaflix-addon
   pm2 save
   pm2 startup
   ```
4. Open port `7000` in your VPS firewall (or put it behind Nginx/Caddy with HTTPS).
5. In Stremio on any device, go to **Addons -> + Add Addon** and directly install using:
   ```text
   http://<YOUR-BDIX-VPS-IP>:7000/manifest.json
   ```
   *(Or `https://your-domain.com/manifest.json` if configured with a reverse proxy & SSL.)*

> **Security Tip:** If hosting on a public IP, consider restricting access or using a reverse proxy with HTTPS/firewall rules as appropriate.

---

## Diagnostic Checks & Troubleshooting

1. **Verify DhakaFlix Access:** From the machine running the add-on, make sure these open in a browser:
   - `http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/`
   - `http://172.16.50.12/DHAKA-FLIX-12/TV-WEB-Series/`
   - `http://172.16.50.14/DHAKA-FLIX-14/`
2. **Test Local Endpoints:** With the add-on running, open:
   - `http://127.0.0.1:7000/manifest.json`
   - `http://127.0.0.1:7000/catalog/movie/dhakaflix_movies_catalog.json`
   - `http://127.0.0.1:7000/catalog/series/dhakaflix_series_catalog.json`
   - `http://127.0.0.1:7000/catalog/movie/dhakaflix_animation_movies.json`
3. **Empty Catalog (`{"metas":[]}`):** Check the terminal output for errors. Make sure your ISP/BDIX connection can reach the DhakaFlix IPs and that no VPN is routing traffic away from BDIX.
4. **Streams on Regular Stremio Pages:** The add-on resolves standard IMDb IDs (`tt...`) via Cinemeta and matches them against DhakaFlix folders. This requires the host machine to have both internet access (for Cinemeta) and BDIX access (for DhakaFlix).

---

## Configuration (`.env`)

You can customize settings in `.env` (copied from `.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Network interface to bind to |
| `PORT` | `7000` | HTTP port for the add-on server |
| `MOVIES_ROOT` | `http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/` | Primary English Movies root URL |
| `SERIES_ROOT` | `http://172.16.50.12/DHAKA-FLIX-12/TV-WEB-Series/` | Primary TV/WEB Series root URL |
| `EXTRA_ROOT` | `http://172.16.50.14/DHAKA-FLIX-14/` | Extra categories root URL |
| `REQUEST_TIMEOUT_MS` | `12000` | HTTP request timeout in milliseconds |
| `CACHE_TTL_SECONDS` | `300` | Directory listing cache TTL (5 minutes) |
| `MAX_CATALOG_ITEMS` | `10000` | Maximum catalog items retained |
| `PAGE_SIZE` | `100` | Catalog page size |
| `MAX_CRAWL_DEPTH` | `12` | Max folder depth when scanning a title folder |
| `MAX_CRAWL_NODES` | `25000` | Max directories visited per recursive scan |
| `CRAWL_CONCURRENCY` | `8` | Concurrent requests during recursive media scans |

---

## How It Works (v2.1.4)

- **Fast Catalog & Targeted Lookup:** Does not crawl the entire library at startup. Movies check matching year-range buckets first; TV series check matching alphabetical groups first, falling back to other groups if needed.
- **Direct HTTP Streams:** Returns direct DhakaFlix video URLs to Stremio instead of proxying video bytes through Node.js.
- **Regular Stremio Title Support:** Accepts standard IMDb IDs (`tt...` and `tt...:season:episode`) so DhakaFlix streams appear directly alongside your other Stremio add-ons.
- **Episode & Poster Detection:** Reads season folders, maps episode naming patterns (`S01E01`, `1x01`, etc.), and detects poster images in title folders.
