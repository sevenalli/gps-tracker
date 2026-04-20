# GPS Tracker — Design Spec
**Date:** 2026-04-09  
**Status:** Approved

---

## Overview

A browser-based mini app that subscribes to MQTT topics over WebSocket and displays the real-time GPS position of one or more vehicles on an interactive world map. Built with Vite + vanilla JS, Leaflet.js, and mqtt.js. No backend required — the browser connects directly to the broker.

---

## Requirements

### Functional
- Subscribe to `Depa/+/gps` and `Depa/+/status` to auto-discover all active vehicles
- Display each vehicle as a marker on a Leaflet/OpenStreetMap map
- Show a trail polyline of the last 50 GPS positions per vehicle
- Top bar: app title, vehicle dropdown selector, GPS fix indicator, MQTT connection status, last-update timestamp
- Bottom strip: Speed (km/h), Altitude (m), Satellites, HDOP, RSSI (dBm), GPRS status, Device ID
- Selecting a vehicle from the dropdown pans the map to that vehicle and updates the status strip
- Map auto-centers on first GPS fix received
- Trail toggle (on/off) with configurable max points

### Non-functional
- All displayed values come from live MQTT — no mock or hardcoded data
- Dark theme throughout
- Runs via `npm run dev` (Vite dev server); `npm run build` produces a static bundle

---

## MQTT Topics & Payloads

### `Depa/<equip>/gps`
```json
{
  "device": "ESP32_SMA_AGD_001",
  "equip": "TI-001",
  "fix": true,
  "sats": 6,
  "lat": 30.428467,
  "lng": -9.640842,
  "speed": 1.2,
  "alt": 18.2,
  "hdop": 3.16,
  "ts": 60674
}
```

### `Depa/<equip>/status`
```json
{
  "device": "ESP32_SMA_AGD_001",
  "equip": "TI-001",
  "rssi": 24,
  "gprs": true,
  "ts": 75725
}
```

The `equip` field in the payload is the vehicle identifier (e.g. `TI-001`). It is also extractable from the topic using the wildcard position.

---

## Architecture

### Stack
- **Vite** — dev server + build tool
- **mqtt.js** — MQTT over WebSocket client
- **Leaflet.js** — interactive map with OpenStreetMap tiles

### File Structure
```
gps/
├── index.html            — HTML shell: top bar, map container, status strip
├── package.json
├── vite.config.js
└── src/
    ├── main.js           — entry point; initialises modules and wires events
    ├── mqtt.js           — broker connection, subscriptions, event emitter
    ├── map.js            — Leaflet map, markers, trail polylines
    ├── ui.js             — vehicle selector dropdown, status strip updates
    └── style.css         — dark theme (GitHub dark palette)
```

### Data Flow
```
MQTT broker (ws://192.168.100.144:9001)
  └─► mqtt.js  ──► emits 'gps'    ──► map.js  (update marker + trail)
                                   └─► ui.js   (update strip fields)
               ──► emits 'status' ──► ui.js   (update RSSI, GPRS)
                                   
Vehicle selector change (ui.js) ──► map.js.panTo(equip)
```

### Module Responsibilities

**`mqtt.js`**
- Connects to `ws://192.168.100.144:9001`
- Subscribes to `Depa/+/gps` and `Depa/+/status`
- Parses JSON payloads; emits typed events (`gps`, `status`) via a simple EventEmitter pattern
- Exposes connection state (`connecting`, `connected`, `disconnected`)
- Config constants at top of file: `BROKER_URL`, `TRAIL_MAX`

**`map.js`**
- Initialises Leaflet map with OpenStreetMap tiles, dark-styled zoom controls
- Maintains a `Map<equip, { marker, trail[] }>` per vehicle
- On `gps` event: creates marker if new, moves marker, appends to trail array (capped at `TRAIL_MAX`), redraws polyline
- Auto-centers on the first GPS fix of each session
- Exposes `panTo(equip)` for the vehicle selector
- Exposes `setTrailVisible(bool)` for the trail toggle

**`ui.js`**
- Renders/updates the vehicle `<select>` dropdown as new equip IDs are discovered
- On vehicle change: calls `map.panTo()` and re-renders the strip for that vehicle
- On `gps` event for selected vehicle: updates Speed, Alt, Sats, HDOP, fix indicator, last-update timestamp
- On `status` event for selected vehicle: updates RSSI, GPRS, Device
- Updates MQTT connection badge in the top bar

**`main.js`**
- Imports and initialises `mqtt`, `map`, `ui`
- Wires `mqtt` events → `map` and `ui`
- Wires `ui` vehicle-select change → `map.panTo`

---

## UI Layout

```
┌─────────────────────────────────────────────────────┐
│  ● GPS TRACKER  │ Vehicle [TI-001 ▾]  │  ● GPS FIX  ● MQTT 192.168.100.144  Updated 2s ago │
├─────────────────────────────────────────────────────┤
│                                                     │
│                  LEAFLET MAP                        │
│          (OpenStreetMap, dark controls)             │
│                                                     │
│   marker with popup · trail polyline                │
│                                                     │
├─────────────────────────────────────────────────────┤
│ Speed 1.2 km/h │ Alt 18.2 m │ Sats 6 │ HDOP 3.16 │ RSSI 24 dBm │ GPRS ✓ │ Device … │ Trail ○ │
└─────────────────────────────────────────────────────┘
```

---

## Configuration

All runtime config lives at the top of `src/mqtt.js`:

```js
export const BROKER_URL = 'ws://192.168.100.144:9001'
export const TRAIL_MAX  = 50   // max trail positions per vehicle
```

---

## Out of Scope
- Historical position storage (no database)
- Authentication / MQTT username+password (can be added later in `mqtt.js`)
- Mobile/responsive layout
- Multiple simultaneous status strips
