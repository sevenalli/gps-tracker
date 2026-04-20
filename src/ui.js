import { panTo, setTrailVisible } from './map.js'

const API = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:3001'

// Per-vehicle data cache
const _cache = { gps: {}, status: {}, can: {}, vehicles: {} }
let _selectedEquip = null
let _updateTimer   = null
let _secondsAgo    = 0

// DOM refs
const _sel        = document.getElementById('vehicle-select')
const _fixBadge   = document.getElementById('fix-badge')
const _mqttBadge  = document.getElementById('mqtt-badge')
const _lastUpdate = document.getElementById('last-update')

// ── Seed vehicle list from REST API ─────────────────────────────────────────
export async function loadVehicles() {
  try {
    const res = await fetch(`${API}/api/vehicles`)
    if (!res.ok) return
    const vehicles = await res.json()
    vehicles.forEach(v => {
      _ensureOption(v.equip)
      _cache.vehicles[v.equip] = v
    })
  } catch { /* backend unreachable, MQTT will fill it in later */ }
}

// ── Init (wire DOM events) ───────────────────────────────────────────────────
export function initUI() {
  _sel.addEventListener('change', () => {
    _selectedEquip = _sel.value
    panTo(_selectedEquip)
    if (_cache.gps[_selectedEquip])    _renderGps(_cache.gps[_selectedEquip])
    if (_cache.status[_selectedEquip]) _renderStatus(_cache.status[_selectedEquip])
    _updatePopover()
  })

  document.getElementById('trail-toggle').addEventListener('change', e => {
    setTrailVisible(e.target.checked)
  })

  _buildPopover()

  const vehicleSection = document.getElementById('vehicle-section')
  vehicleSection.style.position = 'relative'
  vehicleSection.querySelector('label').style.cursor = 'pointer'

  vehicleSection.addEventListener('click', e => {
    if (e.target === _sel) return
    _togglePopover()
  })

  document.addEventListener('click', e => {
    const pop = document.getElementById('vehicle-popover')
    const vs  = document.getElementById('vehicle-section')
    if (pop && !pop.contains(e.target) && !vs.contains(e.target)) {
      pop.classList.remove('open')
    }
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
  if (data.equip === _selectedEquip) {
    _renderStatus(data)
    _updatePopover()
  }
}

// ── CAN event (for popover live battery/engine state) ────────────────────────
export function onCanUi(data) {
  _cache.can[data.equip] = data
  if (data.equip === _selectedEquip) _updatePopover()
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

export function getSelectedEquip() { return _selectedEquip }

// ── Vehicle Status Popover ──────────────────────────────────────────────────
function _buildPopover() {
  const popover = document.createElement('div')
  popover.id = 'vehicle-popover'
  popover.innerHTML = `
    <h3>Status</h3>
    <div id="vpop-equip" class="vpop-row">
      <span class="vpop-label">Equipment</span>
      <span class="vpop-val">—</span>
    </div>
    <div id="vpop-device" class="vpop-row">
      <span class="vpop-label">Device</span>
      <span class="vpop-val">—</span>
    </div>
    <div id="vpop-first" class="vpop-row">
      <span class="vpop-label">First seen</span>
      <span class="vpop-val">—</span>
    </div>
    <div id="vpop-last" class="vpop-row">
      <span class="vpop-label">Last seen</span>
      <span class="vpop-val">—</span>
    </div>
    <div id="vpop-rssi" class="vpop-row">
      <span class="vpop-label">Signal</span>
      <div id="vpop-rssi-bars" class="vpop-rssi-bar"></div>
    </div>
    <div id="vpop-gprs" class="vpop-row">
      <span class="vpop-label">GPRS</span>
      <span class="vpop-val">—</span>
    </div>
    <div id="vpop-bv" class="vpop-row">
      <span class="vpop-label">Battery</span>
      <span class="vpop-val">—</span>
    </div>
    <div id="vpop-es" class="vpop-row">
      <span class="vpop-label">Engine</span>
      <span class="vpop-val">—</span>
    </div>
  `
  document.body.appendChild(popover)
}

function _togglePopover() {
  const pop = document.getElementById('vehicle-popover')
  pop.classList.toggle('open')
  if (pop.classList.contains('open')) {
    _updatePopover()
    const vs = document.getElementById('vehicle-section')
    const rect = vs.getBoundingClientRect()
    pop.style.left = rect.left + 'px'
    pop.style.top = (rect.bottom + 6) + 'px'
  }
}

function _updatePopover() {
  if (!_selectedEquip) return
  const veh = _cache.vehicles[_selectedEquip]
  const status = _cache.status[_selectedEquip]
  const can = _cache.can[_selectedEquip]

  const _set = (id, val) => {
    const el = document.getElementById(id)
    if (el) el.querySelector('.vpop-val').textContent = val ?? '—'
  }

  if (veh) {
    _set('vpop-equip', veh.equip)
    _set('vpop-device', veh.dev ?? '—')
    _set('vpop-first', veh.first_seen ? _fmtDate(veh.first_seen) : '—')
    _set('vpop-last', veh.last_seen ? _fmtDate(veh.last_seen) : '—')
  }

  if (status) {
    const rssi = status.rssi
    const bars = document.getElementById('vpop-rssi-bars')
    if (bars && rssi != null) {
      const val = Math.min(Math.max(rssi, -120), -40)
      const pct = ((val + 120) / 80) * 100
      bars.innerHTML = ''
      for (let i = 0; i < 5; i++) {
        const span = document.createElement('span')
        if ((i + 1) * 20 <= pct) span.classList.add('active')
        bars.appendChild(span)
      }
    }
    _set('vpop-gprs', status.gprs ? '✓' : '✗')
  }

  if (can) {
    const bv = can.bv ?? can.battery_voltage
    if (bv != null) _set('vpop-bv', bv.toFixed(1) + ' V')
    const es = can.es ?? can.engine_state
    if (es != null) _set('vpop-es', _engineStateLabel(es))
  }
}

function _fmtDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function _engineStateLabel(val) {
  const states = ['Off', 'Idle', 'Running', 'Error']
  return states[val] || `${val}`
}
