import L from 'leaflet'

const STORAGE_INDEX = 'routes:index'
const routeKey = id => `route:${id}`
const COLORS = ['#ff9800', '#e040fb', '#69f0ae', '#ff5252', '#40c4ff']

let _map
let _colorIdx = 0
let _onPointCb = null

const _layers = new Map() // id -> { polyline, startMarker, endMarker }

let _recording = {
  active:    false,
  equip:     null,
  buffer:    [],
  startedAt: null
}

function _haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function _readIndex() {
  try { return JSON.parse(localStorage.getItem(STORAGE_INDEX) || '[]') } catch { return [] }
}

function _writeIndex(index) {
  try { localStorage.setItem(STORAGE_INDEX, JSON.stringify(index)) } catch (e) {
    console.warn('[routes] localStorage quota exceeded', e)
  }
}

function _renderRoute(id) {
  const raw = localStorage.getItem(routeKey(id))
  if (!raw) return
  let feature
  try { feature = JSON.parse(raw) } catch { return }

  const { color, name } = feature.properties
  // GeoJSON is [lng, lat]; Leaflet needs [lat, lng]
  const latlngs = feature.geometry.coordinates.map(([lng, lat]) => [lat, lng])
  if (latlngs.length < 2) return

  const polyline = L.polyline(latlngs, {
    color,
    weight: 3,
    opacity: 0.85,
    dashArray: '6 4'
  }).addTo(_map)

  const startMarker = L.circleMarker(latlngs[0], {
    radius: 5,
    color,
    fillColor: color,
    fillOpacity: 1,
    weight: 2
  }).addTo(_map)

  const endMarker = L.marker(latlngs[latlngs.length - 1], {
    icon: L.divIcon({
      className: '',
      html: `<div class="route-label" style="background:${color}">${name}</div>`,
      iconAnchor: [0, 10]
    })
  }).addTo(_map)

  _layers.set(id, { polyline, startMarker, endMarker })
}

export function initRoutes(map) {
  _map = map
  const index = _readIndex()
  index.forEach(entry => {
    if (entry.visible) _renderRoute(entry.id)
  })
}

export function startRecording(equip) {
  if (_recording.active) return
  _recording = { active: true, equip, buffer: [], startedAt: Date.now() }
}

export function feedPoint(data) {
  if (!_recording.active || data.equip !== _recording.equip) return
  const buf = _recording.buffer
  if (buf.length > 0) {
    const last = buf[buf.length - 1]
    if (_haversine(last.lat, last.lng, data.lat, data.lng) < 2) return
  }
  buf.push({ lat: data.lat, lng: data.lng, ts: data.ts ?? Date.now() })
  if (_onPointCb) _onPointCb(buf.length)
}

export function stopRecording(name) {
  if (!_recording.active || _recording.buffer.length < 2) return null

  const id = 'r_' + Date.now()
  const color = COLORS[_colorIdx % COLORS.length]
  _colorIdx++

  const resolvedName = name?.trim() || 'Route ' + new Date().toLocaleString()

  const feature = {
    type: 'Feature',
    properties: { id, name: resolvedName, color, createdAt: _recording.startedAt, recordedBy: _recording.equip },
    geometry: {
      type: 'LineString',
      // GeoJSON order: [lng, lat]
      coordinates: _recording.buffer.map(p => [p.lng, p.lat])
    }
  }

  try {
    localStorage.setItem(routeKey(id), JSON.stringify(feature))
  } catch (e) {
    console.warn('[routes] localStorage quota exceeded', e)
    _recording = { active: false, equip: null, buffer: [], startedAt: null }
    return null
  }

  const entry = {
    id,
    name: resolvedName,
    visible: true,
    color,
    createdAt: _recording.startedAt,
    pointCount: _recording.buffer.length
  }

  const index = _readIndex()
  index.push(entry)
  _writeIndex(index)

  _recording = { active: false, equip: null, buffer: [], startedAt: null }

  _renderRoute(id)
  return entry
}

export function cancelRecording() {
  _recording = { active: false, equip: null, buffer: [], startedAt: null }
}

export function isRecording() { return _recording.active }
export function getRecordingEquip() { return _recording.equip }
export function getRecordingCount() { return _recording.buffer.length }

export function loadRoutes() { return _readIndex() }

export function deleteRoute(id) {
  const layers = _layers.get(id)
  if (layers) {
    layers.polyline.remove()
    layers.startMarker.remove()
    layers.endMarker.remove()
    _layers.delete(id)
  }
  try { localStorage.removeItem(routeKey(id)) } catch {}
  const index = _readIndex().filter(e => e.id !== id)
  _writeIndex(index)
}

export function renameRoute(id, name) {
  const index = _readIndex()
  const entry = index.find(e => e.id === id)
  if (!entry) return
  entry.name = name
  _writeIndex(index)

  // Update the GeoJSON feature name
  const raw = localStorage.getItem(routeKey(id))
  if (raw) {
    try {
      const feature = JSON.parse(raw)
      feature.properties.name = name
      localStorage.setItem(routeKey(id), JSON.stringify(feature))
    } catch {}
  }

  // Update end marker label
  const layers = _layers.get(id)
  if (layers) {
    layers.endMarker.setIcon(L.divIcon({
      className: '',
      html: `<div class="route-label" style="background:${entry.color}">${name}</div>`,
      iconAnchor: [0, 10]
    }))
  }
}

export function setRouteVisible(id, visible) {
  const index = _readIndex()
  const entry = index.find(e => e.id === id)
  if (!entry) return
  entry.visible = visible
  _writeIndex(index)

  if (visible && !_layers.has(id)) {
    _renderRoute(id)
  } else if (!visible && _layers.has(id)) {
    const layers = _layers.get(id)
    layers.polyline.setStyle({ opacity: 0 })
    layers.startMarker.setOpacity(0)
    layers.endMarker.setOpacity(0)
  } else if (visible && _layers.has(id)) {
    const layers = _layers.get(id)
    layers.polyline.setStyle({ opacity: 0.85 })
    layers.startMarker.setOpacity(1)
    layers.endMarker.setOpacity(1)
  }
}

export function setOnPointCallback(fn) { _onPointCb = fn }
