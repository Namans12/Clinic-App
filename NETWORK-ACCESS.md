# LAN Network Access Guide

This app runs on a single clinic PC and is accessible to any device on the same WiFi/LAN network — including the doctor's phone.

---

## 1. Start the App

**Development (hot-reload):**

```bash
npm run dev
```

**Production (after build), recommended for daily use.** Set `JWT_SECRET` first, as described in the README:

```bash
npm run build
npm run start
```

Both commands bind to `0.0.0.0`, making the app reachable from all network interfaces.

---

## 2. Find the Clinic PC's Local IP Address

On the clinic PC, open **Command Prompt** and run:

```bash
ipconfig
```

Look for the line under your active network adapter (usually "Ethernet" or "Wi-Fi"):

```text
IPv4 Address. . . . . . . . . . . : 192.168.1.XXX
```

Note this IP — it's your local address. Example: `192.168.1.105`

---

## 3. Access from Other Devices on the Same Network

From any phone, tablet, or PC on the **same WiFi router**:

```text
http://192.168.1.105:3000
```

Replace `192.168.1.105` with the IP you found above.

> **Port:** `3000` for dev mode. For production (`npm start`), the default is also `3000` unless changed.

---

## 4. Set a Static IP (Recommended)

To avoid the IP changing each restart, assign your clinic PC a **static/reserved IP** in your router settings:

1. Open your router admin panel (usually `http://192.168.1.1` or `http://192.168.0.1`)
2. Find **DHCP Reservation** or **Static DHCP** (varies by router brand)
3. Find your clinic PC's MAC address (from `ipconfig /all` → "Physical Address")
4. Bind that MAC address to a fixed IP (e.g., `192.168.1.100`)

After this, the clinic PC always gets the same IP, so bookmarks on phones won't break.

---

## 5. Install as PWA on Doctor's Phone (Android / iOS)

### Android (Chrome)

1. Open `http://192.168.1.105:3000` in Chrome
2. Tap the **⋮ menu** → **"Add to Home screen"**
3. Tap **"Add"** — the app icon appears on the home screen
4. Open the app from the icon

> Over plain `http://`, Chrome adds a shortcut that may still show the browser bar. A full app install and offline support need `https://`.

### iPhone / iPad (Safari)

1. Open `http://192.168.1.105:3000` in **Safari** (must be Safari for PWA install)
2. Tap the **Share** button (box with arrow)
3. Scroll down and tap **"Add to Home Screen"**
4. Tap **"Add"** — the app icon appears on the home screen

---

## 6. Receptionist PC Access

The receptionist's PC just needs to open the same URL in any browser:

```text
http://192.168.1.105:3000
```

No installation needed. Login with the receptionist account. The doctor and receptionist can use the app simultaneously.

---

## 7. Keyboard Shortcuts (Dashboard)

| Shortcut   | Action                |
| ---------- | --------------------- |
| `Ctrl + N` | New Patient           |
| `Ctrl + B` | New Billing / Receipt |
| `Ctrl + A` | New Appointment       |

> These shortcuts are active when focus is NOT in a text input field.

---

## 8. Security Notes

- This app is **LAN-only** — it is NOT accessible from the internet.
- Only devices on your clinic's WiFi network can reach it.
- Use a **strong WiFi password** to prevent unauthorized access. Over `http://`, passwords and patient data are not encrypted on the network, so keep guests on a separate WiFi network.
- The JWT session expires every 15 minutes (auto-refreshed while active).
- Rate limiting: login is blocked after 5 failed attempts per IP per 15 minutes.
- All passwords are hashed with bcrypt — they are never stored in plain text.

---

## 9. Data & Backup

- All data is stored in `data/clinic.db` (SQLite) on the clinic PC.
- Backups are saved to the `backups/` folder (up to 10 kept automatically).
- Use the **Settings → Create Backup** button regularly.
- Copy the `backups/` folder to an external drive or USB periodically for off-site safety.
