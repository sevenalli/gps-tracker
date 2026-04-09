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
