import L from 'leaflet'
import { getSelectedEquip } from './ui.js'

const API = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:3001'

let _map        = null
let _collapsed  = false
let _trackLayer = null
let _markers    = []
let _trackPoints = []
let _cursorMarker = null

// Playback state
let _playing     = false
let _playIdx     = 0
let _playTimer   = null

// Trips state
let _trips       = []
let _activeTab   = 'track'

export function initHistoryPanel(map) {
  _map = map
  _buildPanel()
}

// ── DOM construction ──────────────────────────────────────────────────────────
function _buildPanel() {
  const panel = document.createElement('div')
  panel.id = 'history-panel'
  panel.innerHTML = `
    <div id="history-panel-header">
      <span>History</span>
      <button id="history-panel-toggle" aria-label="Toggle history panel">▼</button>
    </div>
    <div id="history-panel-body">
      <div class="hist-tabs">
        <button class="hist-tab active" data-tab="track">Track</button>
        <button class="hist-tab" data-tab="trips">Trips</button>
      </div>
      <div id="hist-track-tab" class="hist-tab-content">
        <div class="hist-row">
          <label class="hist-label">Range</label>
          <select id="hist-range">
            <option value="-1h">Last 1 hour</option>
            <option value="-6h">Last 6 hours</option>
            <option value="-24h" selected>Last 24 hours</option>
            <option value="-7d">Last 7 days</option>
            <option value="custom">Custom…</option>
          </select>
        </div>
        <div id="hist-custom" style="display:none" class="hist-custom-block">
          <input type="datetime-local" id="hist-from" />
          <input type="datetime-local" id="hist-to" />
        </div>
        <div class="hist-row">
          <label class="hist-label">Points</label>
          <select id="hist-limit">
            <option value="200">200</option>
            <option value="500" selected>500</option>
            <option value="1000">1 000</option>
            <option value="5000">5 000</option>
          </select>
        </div>
        <button id="hist-load-btn">Load Track</button>
        <div id="hist-status"></div>
        <div id="hist-track-info" style="display:none">
          <div class="hist-info-row">
            <span id="hist-pt-count"></span>
            <button id="hist-export-gpx" title="Export GPX">↓ GPX</button>
            <button id="hist-clear-btn" title="Clear track">✕ Clear</button>
          </div>
          <div id="hist-timeline-wrap">
            <input type="range" id="hist-timeline" min="0" value="0" step="1" />
            <div id="hist-timeline-label"></div>
          </div>
          <div id="hist-playback-controls">
            <button id="hist-play-btn" title="Play/Pause">▶ Play</button>
            <select id="hist-play-speed">
              <option value="1">1×</option>
              <option value="5" selected>5×</option>
              <option value="10">10×</option>
              <option value="30">30×</option>
            </select>
          </div>
        </div>
      </div>
      <div id="hist-trips-tab" class="hist-tab-content" style="display:none">
        <div class="hist-row">
          <label class="hist-label">Range</label>
          <select id="hist-trips-range">
            <option value="-1h">Last 1 hour</option>
            <option value="-6h">Last 6 hours</option>
            <option value="-24h" selected>Last 24 hours</option>
            <option value="-7d">Last 7 days</option>
            <option value="custom">Custom…</option>
          </select>
        </div>
        <div id="hist-trips-custom" style="display:none" class="hist-custom-block">
          <input type="datetime-local" id="hist-trips-from" />
          <input type="datetime-local" id="hist-trips-to" />
        </div>
        <button id="hist-trips-load-btn">Load Trips</button>
        <div id="hist-trips-status"></div>
        <div id="hist-trips-list" style="display:none"></div>
      </div>
    </div>
  `
  document.body.appendChild(panel)

  panel.querySelector('#history-panel-header').addEventListener('click', _toggleCollapse)
  panel.querySelector('#hist-range').addEventListener('change', _onRangeChange)
  panel.querySelector('#hist-load-btn').addEventListener('click', _onLoadClick)
  panel.querySelector('#hist-clear-btn').addEventListener('click', _clearTrack)
  panel.querySelector('#hist-timeline').addEventListener('input', _onTimelineInput)
  panel.querySelector('#hist-play-btn').addEventListener('click', _togglePlayback)
  panel.querySelector('#hist-export-gpx').addEventListener('click', _exportGpx)

  // Tab switching
  panel.querySelectorAll('.hist-tab').forEach(btn => {
    btn.addEventListener('click', e => {
      _activeTab = e.target.dataset.tab
      panel.querySelectorAll('.hist-tab').forEach(b => b.classList.remove('active'))
      panel.querySelectorAll('.hist-tab-content').forEach(c => c.style.display = 'none')
      e.target.classList.add('active')
      document.getElementById(`hist-${_activeTab}-tab`).style.display = 'block'
    })
  })

  panel.querySelector('#hist-trips-range').addEventListener('change', _onTripsRangeChange)
  panel.querySelector('#hist-trips-load-btn').addEventListener('click', _onTripsLoadClick)
}

function _toggleCollapse() {
  _collapsed = !_collapsed
  document.getElementById('history-panel-body').classList.toggle('collapsed', _collapsed)
  document.getElementById('history-panel-toggle').textContent = _collapsed ? '▶' : '▼'
}

function _onRangeChange(e) {
  document.getElementById('hist-custom').style.display =
    e.target.value === 'custom' ? 'flex' : 'none'
}

// ── Load GPS track ────────────────────────────────────────────────────────────
async function _onLoadClick() {
  const equip = getSelectedEquip()
  if (!equip) { _setStatus('Select a vehicle first', 'warn'); return }

  const range = document.getElementById('hist-range').value
  const limit = document.getElementById('hist-limit').value
  let from, to

  if (range === 'custom') {
    from = document.getElementById('hist-from').value
    to   = document.getElementById('hist-to').value
    if (!from) { _setStatus('Set a start date', 'warn'); return }
  } else {
    from = range
  }

  _setStatus('Loading…', 'info')
  _clearTrack()

  try {
    const params = new URLSearchParams({ equip, from, limit })
    if (to) params.set('to', to)
    const res = await fetch(`${API}/api/history/gps?${params}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const rows = await res.json()
    if (rows.length === 0) { _setStatus('No data in this range', 'warn'); return }
    _trackPoints = rows
    _renderTrack(rows)
    _setStatus(`${rows.length} points loaded`, 'ok')
  } catch (err) {
    _setStatus(`Error: ${err.message}`, 'error')
  }
}

function _renderTrack(rows) {
  const coords = rows.map(r => [r.lat, r.lng])

  _trackLayer = L.polyline(coords, {
    color: '#facc15', weight: 2, opacity: 0.8, dashArray: '5 4'
  }).addTo(_map)

  const startM = L.circleMarker(coords[0], {
    radius: 6, color: '#3fb950', fillColor: '#3fb950', fillOpacity: 1, weight: 2
  }).bindTooltip(`Start: ${_fmtTime(rows[0].time)}`, { direction: 'top' }).addTo(_map)

  const endM = L.circleMarker(coords[coords.length - 1], {
    radius: 6, color: '#f85149', fillColor: '#f85149', fillOpacity: 1, weight: 2
  }).bindTooltip(`End: ${_fmtTime(rows[rows.length - 1].time)}`, { direction: 'top' }).addTo(_map)

  _markers = [startM, endM]
  _map.fitBounds(_trackLayer.getBounds(), { padding: [40, 40] })

  const slider = document.getElementById('hist-timeline')
  document.getElementById('hist-track-info').style.display = 'block'
  slider.max   = rows.length - 1
  slider.value = rows.length - 1
  document.getElementById('hist-pt-count').textContent =
    `${rows.length} pts · ${_fmtTime(rows[0].time)} → ${_fmtTime(rows[rows.length - 1].time)}`
  _updateTimelineLabel(rows.length - 1)
}

// ── Scrub / cursor ────────────────────────────────────────────────────────────
function _onTimelineInput(e) {
  const idx = Number(e.target.value)
  if (!_trackPoints.length) return
  _moveCursor(idx)
}

function _moveCursor(idx) {
  const pt = _trackPoints[idx]
  if (!pt) return
  _updateTimelineLabel(idx)
  document.getElementById('hist-timeline').value = idx

  if (_cursorMarker) _cursorMarker.remove()
  _cursorMarker = L.circleMarker([pt.lat, pt.lng], {
    radius: 7, color: '#facc15', fillColor: '#facc15', fillOpacity: 1, weight: 2
  }).bindTooltip(
    `${_fmtTime(pt.time)}<br>Spd: ${pt.spd ?? '—'} km/h · Alt: ${pt.alt ?? '—'} m`,
    { permanent: false, direction: 'top', className: 'trail-tooltip' }
  ).addTo(_map)
}

function _updateTimelineLabel(idx) {
  const pt = _trackPoints[idx]
  if (!pt) return
  document.getElementById('hist-timeline-label').textContent =
    `${_fmtTime(pt.time)} · ${pt.spd ?? '—'} km/h`
}

// ── Playback ──────────────────────────────────────────────────────────────────
function _togglePlayback() {
  if (_playing) {
    _pausePlayback()
  } else {
    _startPlayback()
  }
}

function _startPlayback() {
  if (!_trackPoints.length) return
  // If at end, restart from beginning
  if (_playIdx >= _trackPoints.length - 1) _playIdx = 0
  _playing = true
  document.getElementById('hist-play-btn').textContent = '⏸ Pause'

  const speed    = Number(document.getElementById('hist-play-speed').value)
  // Advance ~10 frames/sec, step = speed points per frame
  const step     = Math.max(1, Math.round(speed))
  const interval = Math.max(50, Math.round(1000 / 10))

  _playTimer = setInterval(() => {
    _moveCursor(_playIdx)
    _playIdx += step
    if (_playIdx >= _trackPoints.length) {
      _pausePlayback()
      _playIdx = _trackPoints.length - 1
      _moveCursor(_playIdx)
    }
  }, interval)
}

function _pausePlayback() {
  _playing = false
  clearInterval(_playTimer)
  _playTimer = null
  document.getElementById('hist-play-btn').textContent = '▶ Play'
}

// ── Export GPX ────────────────────────────────────────────────────────────────
function _exportGpx() {
  if (!_trackPoints.length) return
  const equip = getSelectedEquip() ?? 'vehicle'
  const pts = _trackPoints.map(p =>
    `    <trkpt lat="${p.lat}" lon="${p.lng}">
      <ele>${p.alt ?? 0}</ele>
      <time>${new Date(p.time).toISOString()}</time>
      <extensions><speed>${p.spd ?? 0}</speed></extensions>
    </trkpt>`
  ).join('\n')

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GPS Tracker">
  <trk>
    <name>${equip}</name>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>`

  const t0 = new Date(_trackPoints[0].time).toISOString().slice(0,16).replace(/[T:]/g,'-')
  const t1 = new Date(_trackPoints[_trackPoints.length-1].time).toISOString().slice(0,16).replace(/[T:]/g,'-')
  _download(`${equip}_${t0}_${t1}.gpx`, gpx, 'application/gpx+xml')
}

function _clearTrack() {
  _pausePlayback()
  if (_trackLayer)   { _trackLayer.remove();  _trackLayer = null }
  if (_cursorMarker) { _cursorMarker.remove(); _cursorMarker = null }
  _markers.forEach(m => m.remove())
  _markers = []
  _trackPoints = []
  _playIdx = 0
  document.getElementById('hist-track-info').style.display = 'none'
  document.getElementById('hist-timeline').value = 0
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function _setStatus(msg, type) {
  const el = document.getElementById('hist-status')
  el.textContent = msg
  el.className = 'hist-status hist-status--' + type
}

function _fmtTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function _download(filename, content, mime) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type: mime }))
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

// ── Trips Tab ─────────────────────────────────────────────────────────────────
function _onTripsRangeChange(e) {
  document.getElementById('hist-trips-custom').style.display =
    e.target.value === 'custom' ? 'flex' : 'none'
}

async function _onTripsLoadClick() {
  const equip = getSelectedEquip()
  if (!equip) { _setTripsStatus('Select a vehicle first', 'warn'); return }

  const range = document.getElementById('hist-trips-range').value
  const to    = document.getElementById('hist-trips-to').value
  let from = range === 'custom' ? document.getElementById('hist-trips-from').value : range

  if (range === 'custom' && !from) { _setTripsStatus('Set a start date', 'warn'); return }

  _setTripsStatus('Loading…', 'info')

  try {
    const params = new URLSearchParams({ equip, from })
    if (to) params.set('to', to)
    const res = await fetch(`${API}/api/history/trips?${params}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const trips = await res.json()
    if (trips.length === 0) { _setTripsStatus('No trips in this range', 'warn'); return }
    _trips = trips
    _renderTrips(trips)
    _setTripsStatus(`${trips.length} trips found`, 'ok')
  } catch (err) {
    _setTripsStatus(`Error: ${err.message}`, 'error')
  }
}

function _renderTrips(trips) {
  const list = document.getElementById('hist-trips-list')
  list.innerHTML = ''
  list.style.display = 'block'

  trips.forEach((trip, idx) => {
    const card = document.createElement('div')
    card.className = 'hist-trip-card'
    const dur = _fmtDuration(trip.duration_s)
    const dist = (trip.distance_m / 1000).toFixed(1)
    card.innerHTML = `
      <div class="hist-trip-header">
        <strong>${_fmtTime(trip.start)} → ${_fmtTime(trip.end)}</strong>
      </div>
      <div class="hist-trip-details">
        <span title="Duration">${dur}</span>
        <span title="Distance">${dist} km</span>
        <span title="Avg speed">${trip.avg_spd} km/h</span>
        <span title="Max speed">${trip.max_spd} km/h</span>
      </div>
    `
    card.addEventListener('click', () => _loadTripOnMap(trip))
    list.appendChild(card)
  })
}

function _loadTripOnMap(trip) {
  if (!trip.points || trip.points.length === 0) return
  _clearTrack()
  _trackPoints = trip.points
  _renderTrack(trip.points)
}

function _fmtDuration(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

function _setTripsStatus(msg, type) {
  const el = document.getElementById('hist-trips-status')
  el.textContent = msg
  el.className = 'hist-status hist-status--' + type
}
