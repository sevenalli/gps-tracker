# GPS Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Vite + vanilla JS browser app that subscribes to MQTT over WebSocket and shows live vehicle GPS positions on a Leaflet map with trail polylines and a telemetry strip.

**Architecture:** The browser connects directly to the MQTT broker via WebSocket (`ws://192.168.100.144:9001`). Four modules (`mqtt.js`, `map.js`, `ui.js`, `main.js`) are wired together in `main.js` — MQTT events flow into map updates and UI updates independently. No backend required.

**Tech Stack:** Vite 5, vanilla JS (ES modules), mqtt.js 5, Leaflet.js 1.9, OpenStreetMap tiles.

---

## File Map

| File | Responsibility |
|------|---------------|
| `index.html` | HTML shell — top bar, `#map` div, bottom strip, script entry |
| `src/style.css` | Dark theme (GitHub dark palette), layout with CSS fixed positioning |
| `src/mqtt.js` | MQTT WebSocket connection, topic subscriptions, tiny event emitter |
| `src/map.js` | Leaflet map init, per-vehicle markers + trail polylines, `panTo`, `setTrailVisible` |
| `src/ui.js` | Vehicle `<select>` dropdown, bottom strip field updates, connection badge |
| `src/main.js` | Entry point — initialises all modules, wires events together |
| `package.json` | Dependencies + npm scripts |
| `vite.config.js` | Minimal Vite config (port 5173) |
| `.gitignore` | Ignores `node_modules`, `dist`, `.superpowers` |

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `vite.config.js`
- Create: `.gitignore`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "gps-tracker",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "leaflet": "^1.9.4",
    "mqtt": "^5.10.1"
  },
  "devDependencies": {
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 2: Create `vite.config.js`**

```js
import { defineConfig } from 'vite'

export default defineConfig({
  server: { port: 5173 }
})
```

- [ ] **Step 3: Create `.gitignore`**

```
node_modules/
dist/
.superpowers/
```

- [ ] **Step 4: Install dependencies**

```bash
npm install
```

Expected: `node_modules/` created, no errors. Verify with:
```bash
ls node_modules/mqtt node_modules/leaflet node_modules/vite
```

- [ ] **Step 5: Commit**

```bash
git init
git add package.json vite.config.js .gitignore package-lock.json
git commit -m "chore: initialise vite project with mqtt and leaflet"
```

---

## Task 2: HTML Shell

**Files:**
- Create: `index.html`

- [ ] **Step 1: Create `index.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GPS Tracker</title>
</head>
<body>

  <!-- TOP BAR -->
  <header id="topbar">
    <div id="brand">
      <span id="brand-dot"></span>
      <span id="brand-title">GPS TRACKER</span>
    </div>
    <div id="vehicle-section">
      <label for="vehicle-select">Vehicle</label>
      <select id="vehicle-select"></select>
    </div>
    <div id="status-section">
      <span id="fix-badge" class="badge">GPS FIX</span>
      <span id="mqtt-badge" class="badge">MQTT</span>
      <span id="broker-label">192.168.100.144</span>
      <span id="last-update"></span>
    </div>
  </header>

  <!-- MAP -->
  <div id="map"></div>

  <!-- BOTTOM STRIP -->
  <footer id="strip">
    <div class="strip-item">
      <span class="strip-label">Speed</span>
      <span class="strip-value" id="s-speed">—</span>
      <span class="strip-unit">km/h</span>
    </div>
    <div class="strip-item">
      <span class="strip-label">Altitude</span>
      <span class="strip-value" id="s-alt">—</span>
      <span class="strip-unit">m</span>
    </div>
    <div class="strip-item">
      <span class="strip-label">Satellites</span>
      <span class="strip-value" id="s-sats">—</span>
    </div>
    <div class="strip-item">
      <span class="strip-label">HDOP</span>
      <span class="strip-value" id="s-hdop">—</span>
    </div>
    <div class="strip-item">
      <span class="strip-label">RSSI</span>
      <span class="strip-value" id="s-rssi">—</span>
      <span class="strip-unit">dBm</span>
    </div>
    <div class="strip-item">
      <span class="strip-label">GPRS</span>
      <span class="strip-value" id="s-gprs">—</span>
    </div>
    <div class="strip-item strip-wide">
      <span class="strip-label">Device</span>
      <span class="strip-value" id="s-device">—</span>
    </div>
    <div class="strip-item strip-trail">
      <span class="strip-label">Trail</span>
      <label class="toggle">
        <input type="checkbox" id="trail-toggle" checked />
        <span class="slider"></span>
      </label>
    </div>
  </footer>

  <script type="module" src="/src/main.js"></script>
</body>
</html>
```

- [ ] **Step 2: Verify structure in browser**

```bash
npm run dev
```

Open `http://localhost:5173`. Expected: blank dark page (no CSS yet), HTML elements present in DevTools. No console errors.

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add html shell with topbar, map container, and status strip"
```

---

## Task 3: Dark Theme CSS

**Files:**
- Create: `src/style.css`

- [ ] **Step 1: Create `src/style.css`**

```css
:root {
  --bg-primary:   #0d1117;
  --bg-secondary: #161b22;
  --border:       #21262d;
  --border-muted: #30363d;
  --text-primary: #e6edf3;
  --text-muted:   #8b949e;
  --accent:       #00e5ff;
  --green:        #3fb950;
  --topbar-h:     48px;
  --strip-h:      54px;
}

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

html, body {
  height: 100%;
  background: var(--bg-primary);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 13px;
  overflow: hidden;
}

/* ── TOP BAR ── */
#topbar {
  position: fixed;
  top: 0; left: 0; right: 0;
  height: var(--topbar-h);
  background: var(--bg-primary);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  padding: 0 16px;
  gap: 16px;
  z-index: 1000;
}

#brand { display: flex; align-items: center; gap: 8px; }

#brand-dot {
  width: 10px; height: 10px;
  background: var(--accent);
  border-radius: 50%;
  box-shadow: 0 0 8px var(--accent);
}

#brand-title {
  font-weight: 700;
  font-size: 14px;
  letter-spacing: 1px;
}

#vehicle-section {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 16px;
  border-left: 1px solid var(--border);
}

#vehicle-section label {
  color: var(--text-muted);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

#vehicle-select {
  background: var(--bg-secondary);
  border: 1px solid var(--border-muted);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 12px;
  padding: 4px 10px;
  cursor: pointer;
  outline: none;
}

#status-section {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-left: auto;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--text-muted);
}

.badge::before {
  content: '';
  display: inline-block;
  width: 7px; height: 7px;
  border-radius: 50%;
  background: var(--border-muted);
  transition: background 0.3s;
}

.badge.connected::before { background: var(--accent); box-shadow: 0 0 5px var(--accent); }
.badge.fix::before        { background: var(--green); }

#broker-label { color: var(--accent); font-size: 11px; }
#last-update  { color: var(--text-muted); font-size: 11px; min-width: 100px; }

/* ── MAP ── */
#map {
  position: fixed;
  top: var(--topbar-h);
  bottom: var(--strip-h);
  left: 0; right: 0;
  z-index: 1;
}

/* Leaflet dark controls */
.leaflet-bar a {
  background: rgba(13,17,23,0.9) !important;
  border-color: var(--border-muted) !important;
  color: var(--text-primary) !important;
}
.leaflet-bar a:hover { background: var(--bg-secondary) !important; }
.leaflet-popup-content-wrapper {
  background: rgba(13,17,23,0.95);
  border: 1px solid var(--border-muted);
  border-radius: 8px;
  color: var(--text-primary);
  box-shadow: 0 4px 20px rgba(0,0,0,0.5);
}
.leaflet-popup-tip { background: rgba(13,17,23,0.95); }

/* ── BOTTOM STRIP ── */
#strip {
  position: fixed;
  bottom: 0; left: 0; right: 0;
  height: var(--strip-h);
  background: var(--bg-primary);
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  padding: 0 20px;
  z-index: 1000;
}

.strip-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 16px;
  border-right: 1px solid var(--border);
}
.strip-item:first-child { padding-left: 0; }
.strip-item:last-child  { border-right: none; margin-left: auto; }

.strip-label {
  font-size: 9px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 2px;
  white-space: nowrap;
}

.strip-value {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
}

.strip-wide .strip-value { font-size: 10px; color: var(--text-muted); }
.strip-unit { font-size: 9px; color: var(--text-muted); }

/* Trail toggle */
.strip-trail { flex-direction: row; gap: 8px; }
.strip-trail .strip-label { margin-bottom: 0; }

.toggle { position: relative; display: inline-block; width: 36px; height: 18px; }
.toggle input { opacity: 0; width: 0; height: 0; }

.slider {
  position: absolute; inset: 0;
  background: var(--border-muted);
  border-radius: 9px;
  cursor: pointer;
  transition: background 0.2s;
}
.slider::before {
  content: '';
  position: absolute;
  width: 14px; height: 14px;
  left: 2px; top: 2px;
  background: white;
  border-radius: 50%;
  transition: transform 0.2s;
}
.toggle input:checked + .slider             { background: #238636; }
.toggle input:checked + .slider::before     { transform: translateX(18px); }
```

- [ ] **Step 2: Import CSS in a temporary entry to verify**

Create `src/main.js` (temporary, just the import):
```js
import './style.css'
```

- [ ] **Step 3: Verify layout in browser**

`npm run dev` → `http://localhost:5173`.

Expected:
- Dark background fills entire viewport
- Top bar fixed at top, bottom strip fixed at bottom
- `#map` area fills the middle (empty for now)
- Brand dot glows cyan
- No layout overflow or scrollbars

- [ ] **Step 4: Commit**

```bash
git add src/style.css src/main.js
git commit -m "feat: add dark theme css layout"
```

---

## Task 4: MQTT Module

**Files:**
- Modify: `src/mqtt.js` (create)

- [ ] **Step 1: Create `src/mqtt.js`**

```js
import mqtt from 'mqtt'

export const BROKER_URL = 'ws://192.168.100.144:9001'
export const TRAIL_MAX  = 50

// ── Tiny event emitter ──────────────────────────────────────────────────────
const _listeners = {}

export function on(event, fn) {
  if (!_listeners[event]) _listeners[event] = []
  _listeners[event].push(fn)
}

function _emit(event, data) {
  _listeners[event]?.forEach(fn => fn(data))
}

// ── Connection state ────────────────────────────────────────────────────────
let _state = 'disconnected'
export function getState() { return _state }

// ── Connect ─────────────────────────────────────────────────────────────────
export function connect() {
  const client = mqtt.connect(BROKER_URL)

  client.on('connect', () => {
    _state = 'connected'
    _emit('connectionChange', _state)
    client.subscribe('Depa/+/gps')
    client.subscribe('Depa/+/status')
  })

  client.on('reconnect', () => {
    _state = 'connecting'
    _emit('connectionChange', _state)
  })

  client.on('error', () => {
    _state = 'disconnected'
    _emit('connectionChange', _state)
  })

  client.on('offline', () => {
    _state = 'disconnected'
    _emit('connectionChange', _state)
  })

  client.on('message', (topic, payload) => {
    let data
    try { data = JSON.parse(payload.toString()) } catch { return }

    const type = topic.split('/')[2]   // 'gps' | 'status'
    if (type === 'gps')    _emit('gps', data)
    else if (type === 'status') _emit('status', data)
  })
}
```

- [ ] **Step 2: Wire temporary test in `src/main.js`**

Replace `src/main.js` with:
```js
import './style.css'
import { connect, on } from './mqtt.js'

on('connectionChange', state => console.log('[mqtt] state:', state))
on('gps',    data => console.log('[gps]', data))
on('status', data => console.log('[status]', data))

connect()
```

- [ ] **Step 3: Verify MQTT connection in browser console**

`npm run dev` → `http://localhost:5173` → open DevTools console.

Expected within 2 seconds:
```
[mqtt] state: connected
```

Then, when your ESP32 publishes: GPS and status objects appear in the console. If the broker is unreachable, you will see `[mqtt] state: connecting` repeating — check that `ws://192.168.100.144:9001` is reachable from your browser's network.

- [ ] **Step 4: Commit**

```bash
git add src/mqtt.js src/main.js
git commit -m "feat: add mqtt module with websocket connection and topic subscriptions"
```

---

## Task 5: Map Module

**Files:**
- Create: `src/map.js`

- [ ] **Step 1: Create `src/map.js`**

```js
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { TRAIL_MAX } from './mqtt.js'

let _map
let _firstFix = true
let _trailVisible = true

// vehicles: Map<equip, { marker: L.Marker, polyline: L.Polyline, trail: [lat,lng][] }>
const _vehicles = new Map()

// ── Init ────────────────────────────────────────────────────────────────────
export function initMap() {
  _map = L.map('map', { center: [20, 0], zoom: 3, zoomControl: true })

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a>',
    maxZoom: 19
  }).addTo(_map)
}

// ── Vehicle marker icon ──────────────────────────────────────────────────────
function _makeIcon() {
  return L.divIcon({
    className: '',
    html: `<div style="
      width:16px;height:16px;
      background:#00e5ff;
      border-radius:50%;
      border:2px solid white;
      box-shadow:0 0 0 4px rgba(0,229,255,0.25),0 0 12px #00e5ff;
    "></div>`,
    iconSize:   [16, 16],
    iconAnchor: [8, 8],
    popupAnchor:[0, -14]
  })
}

// ── Update vehicle position ──────────────────────────────────────────────────
export function updateVehicle(data) {
  const { equip, lat, lng, speed, alt } = data

  if (!_vehicles.has(equip)) {
    const marker = L.marker([lat, lng], { icon: _makeIcon() })
      .bindPopup('')
      .addTo(_map)

    const polyline = L.polyline([], {
      color: '#00e5ff',
      weight: 2,
      opacity: _trailVisible ? 0.5 : 0,
      dashArray: '4 3'
    }).addTo(_map)

    _vehicles.set(equip, { marker, polyline, trail: [] })

    // Auto-center on very first GPS fix of the session
    if (_firstFix) {
      _map.setView([lat, lng], 15)
      _firstFix = false
    }
  }

  const v = _vehicles.get(equip)

  v.marker.setLatLng([lat, lng])
  v.marker.setPopupContent(`
    <div style="min-width:140px;font-size:12px;line-height:1.7">
      <strong style="color:#00e5ff;font-size:13px">${equip}</strong><br>
      ${lat.toFixed(6)}°, ${lng.toFixed(6)}°<br>
      <span style="color:#8b949e">Speed</span> ${speed} km/h
      &nbsp;·&nbsp;
      <span style="color:#8b949e">Alt</span> ${alt} m
    </div>
  `)

  // Append to trail, cap at TRAIL_MAX
  v.trail.push([lat, lng])
  if (v.trail.length > TRAIL_MAX) v.trail.shift()
  v.polyline.setLatLngs(v.trail)
}

// ── Pan to vehicle ───────────────────────────────────────────────────────────
export function panTo(equip) {
  const v = _vehicles.get(equip)
  if (v) _map.panTo(v.marker.getLatLng())
}

// ── Trail visibility toggle ──────────────────────────────────────────────────
export function setTrailVisible(visible) {
  _trailVisible = visible
  _vehicles.forEach(v => v.polyline.setStyle({ opacity: visible ? 0.5 : 0 }))
}

// ── List known vehicles ──────────────────────────────────────────────────────
export function getVehicleIds() {
  return [..._vehicles.keys()]
}
```

- [ ] **Step 2: Wire map into `src/main.js` temporarily**

```js
import './style.css'
import { connect, on } from './mqtt.js'
import { initMap, updateVehicle } from './map.js'

initMap()

on('connectionChange', state => console.log('[mqtt] state:', state))
on('gps', data => {
  console.log('[gps]', data)
  updateVehicle(data)
})

connect()
```

- [ ] **Step 3: Verify map renders and vehicle appears**

`npm run dev` → `http://localhost:5173`.

Expected:
- World map fills the middle area with OpenStreetMap tiles
- Dark-styled zoom controls (top-left)
- When ESP32 publishes a GPS message: a glowing cyan dot appears at the vehicle's coordinates
- Map auto-centers on the first fix (zoom 15)
- Clicking the marker shows a popup with equip name, coords, speed, altitude
- After several GPS messages: a dashed cyan polyline trail appears behind the marker

- [ ] **Step 4: Commit**

```bash
git add src/map.js src/main.js
git commit -m "feat: add leaflet map with vehicle markers and trail polylines"
```

---

## Task 6: UI Module

**Files:**
- Create: `src/ui.js`

- [ ] **Step 1: Create `src/ui.js`**

```js
import { panTo, setTrailVisible } from './map.js'

// Per-vehicle data cache
const _cache = { gps: {}, status: {} }
let _selectedEquip = null
let _updateTimer   = null
let _secondsAgo    = 0

// DOM refs
const _sel        = document.getElementById('vehicle-select')
const _fixBadge   = document.getElementById('fix-badge')
const _mqttBadge  = document.getElementById('mqtt-badge')
const _lastUpdate = document.getElementById('last-update')

// ── Init (wire DOM events) ───────────────────────────────────────────────────
export function initUI() {
  _sel.addEventListener('change', () => {
    _selectedEquip = _sel.value
    panTo(_selectedEquip)
    if (_cache.gps[_selectedEquip])    _renderGps(_cache.gps[_selectedEquip])
    if (_cache.status[_selectedEquip]) _renderStatus(_cache.status[_selectedEquip])
  })

  document.getElementById('trail-toggle').addEventListener('change', e => {
    setTrailVisible(e.target.checked)
  })
}

// ── Connection badge ─────────────────────────────────────────────────────────
export function updateConnectionBadge(state) {
  if (state === 'connected') {
    _mqttBadge.classList.add('connected')
    _mqttBadge.textContent = 'MQTT'
  } else {
    _mqttBadge.classList.remove('connected')
    _mqttBadge.textContent = state === 'connecting' ? 'CONNECTING…' : 'MQTT OFFLINE'
  }
}

// ── GPS event ────────────────────────────────────────────────────────────────
export function onGps(data) {
  _cache.gps[data.equip] = data
  _ensureOption(data.equip)
  if (data.equip === _selectedEquip) _renderGps(data)
}

// ── Status event ─────────────────────────────────────────────────────────────
export function onStatus(data) {
  _cache.status[data.equip] = data
  if (data.equip === _selectedEquip) _renderStatus(data)
}

// ── Private helpers ──────────────────────────────────────────────────────────
function _ensureOption(equip) {
  if ([..._sel.options].some(o => o.value === equip)) return

  const opt = document.createElement('option')
  opt.value = opt.textContent = equip
  _sel.appendChild(opt)

  // Auto-select first discovered vehicle
  if (!_selectedEquip) {
    _sel.value = equip
    _selectedEquip = equip
  }
}

function _renderGps(data) {
  document.getElementById('s-speed').textContent = data.speed ?? '—'
  document.getElementById('s-alt').textContent   = data.alt   ?? '—'
  document.getElementById('s-sats').textContent  = data.sats  ?? '—'
  document.getElementById('s-hdop').textContent  = data.hdop  ?? '—'

  if (data.fix) _fixBadge.classList.add('fix')
  else          _fixBadge.classList.remove('fix')

  _lastUpdate.textContent = 'Updated just now'
  _startUpdateTimer()
}

function _renderStatus(data) {
  document.getElementById('s-rssi').textContent   = data.rssi ?? '—'
  document.getElementById('s-gprs').textContent   = data.gprs ? '✓' : '✗'
  document.getElementById('s-device').textContent = data.device ?? '—'
}

function _startUpdateTimer() {
  clearInterval(_updateTimer)
  _secondsAgo = 0
  _updateTimer = setInterval(() => {
    _secondsAgo++
    _lastUpdate.textContent = `Updated ${_secondsAgo}s ago`
  }, 1000)
}
```

- [ ] **Step 2: Verify UI module compiles**

With the current `main.js` (from Task 5), add a temporary import at the top to check for errors:

In `src/main.js`, add:
```js
import { initUI, onGps, onStatus, updateConnectionBadge } from './ui.js'
```

Run `npm run dev` — expected: no console errors related to imports.

- [ ] **Step 3: Commit**

```bash
git add src/ui.js src/main.js
git commit -m "feat: add ui module for vehicle selector and status strip"
```

---

## Task 7: Wire Everything in `main.js`

**Files:**
- Modify: `src/main.js`

- [ ] **Step 1: Replace `src/main.js` with final wiring**

```js
import './style.css'
import { connect, on }                              from './mqtt.js'
import { initMap, updateVehicle }                   from './map.js'
import { initUI, onGps, onStatus, updateConnectionBadge } from './ui.js'

initMap()
initUI()

on('gps', data => {
  updateVehicle(data)
  onGps(data)
})

on('status', data => {
  onStatus(data)
})

on('connectionChange', state => {
  updateConnectionBadge(state)
})

connect()
```

- [ ] **Step 2: Full integration verification**

`npm run dev` → `http://localhost:5173`.

Work through this checklist:

**Connection**
- [ ] MQTT badge shows "MQTT" with cyan dot when broker is reachable
- [ ] MQTT badge shows "MQTT OFFLINE" when broker is unreachable

**First GPS message (publish one manually or wait for ESP32)**
- [ ] Map auto-centers on vehicle coordinates at zoom 15
- [ ] Cyan glowing marker appears at correct lat/lng
- [ ] Vehicle ID (`TI-001`) appears in the `<select>` dropdown
- [ ] Bottom strip shows: Speed, Altitude, Satellites, HDOP from the GPS payload
- [ ] Fix badge turns green when `fix: true`
- [ ] "Updated just now" appears, then counts up ("Updated 1s ago", "2s ago"…)

**Status message**
- [ ] RSSI, GPRS (✓/✗), Device fields update in the bottom strip

**Trail**
- [ ] After several GPS messages: dashed cyan polyline trails behind the marker
- [ ] Trail toggle (bottom-right) hides/shows the polyline
- [ ] Trail never exceeds 50 points (check `_vehicles.get('TI-001').trail.length` in DevTools console after 60+ messages)

**Multiple vehicles** (if available)
- [ ] Each new `equip` value adds an option to the dropdown
- [ ] Switching the dropdown pans the map to that vehicle and updates the strip

- [ ] **Step 3: Commit**

```bash
git add src/main.js
git commit -m "feat: wire all modules together in main.js"
```

---

## Task 8: Production Build Verification

**Files:** none (verification only)

- [ ] **Step 1: Run production build**

```bash
npm run build
```

Expected output:
```
dist/index.html
dist/assets/index-[hash].js
dist/assets/index-[hash].css
```
No errors.

- [ ] **Step 2: Preview production build**

```bash
npm run preview
```

Open `http://localhost:4173`.

Expected: identical behaviour to dev server — MQTT connects, map renders, telemetry updates live.

- [ ] **Step 3: Final commit**

```bash
git add dist/ -f   # optional — only if you want to commit the build
git commit -m "feat: gps tracker complete - vite build verified"
```

> Note: if you don't want to commit `dist/`, add `dist/` to `.gitignore` instead.

---

## Self-Review Checklist

**Spec coverage:**
- [x] Subscribe to `Depa/+/gps` and `Depa/+/status` → Task 4
- [x] Display each vehicle as a marker → Task 5
- [x] Trail polyline (last 50 pts) → Task 5
- [x] Top bar: title, dropdown, fix badge, MQTT badge, last-update → Tasks 2, 3, 6
- [x] Bottom strip: Speed, Alt, Sats, HDOP, RSSI, GPRS, Device → Tasks 2, 3, 6
- [x] Selecting vehicle pans map + updates strip → Task 6
- [x] Auto-center on first fix → Task 5
- [x] Trail toggle → Tasks 2, 3, 5, 6
- [x] All values from live MQTT, no mock data → Tasks 4–7
- [x] Dark theme → Task 3
- [x] `npm run dev` + `npm run build` → Tasks 1, 8
- [x] Config constants `BROKER_URL`, `TRAIL_MAX` in `mqtt.js` → Task 4

**Type/name consistency across tasks:**
- `updateVehicle(data)` used in Task 5 (defined) and Task 7 (called) ✓
- `onGps(data)` / `onStatus(data)` defined in Task 6, called in Task 7 ✓
- `updateConnectionBadge(state)` defined in Task 6, called in Task 7 ✓
- `initMap()` / `initUI()` defined in Tasks 5/6, called in Task 7 ✓
- `panTo(equip)` defined in Task 5, imported in Task 6 ✓
- `setTrailVisible(visible)` defined in Task 5, imported in Task 6 ✓
- `TRAIL_MAX` exported from Task 4, imported in Task 5 ✓
