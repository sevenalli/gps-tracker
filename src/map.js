import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { TRAIL_MAX } from './mqtt.js'

let _map
let _firstFix = true
let _trailVisible = true

// vehicles: Map<equip, { marker: L.Marker, polyline: L.Polyline, trail: [{lat, lng, dist?}], tooltips: L.Tooltip[] }>
const _vehicles = new Map()

// Haversine formula - distance in meters between two lat/lng points
function _haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Format distance for display
function _formatDist(m) {
  if (m == null) return '—'
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`
}

// ── Init ────────────────────────────────────────────────────────────────────
export function initMap() {
  _map = L.map('map', { center: [20, 0], zoom: 3, zoomControl: true })

  const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a>',
    maxZoom: 19
  })

  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      attribution: 'Tiles © Esri — Source: Esri, DigitalGlobe, GeoEye, Earthstar Geographics, CNES/Airbus DS, USDA, USGS, AeroGRID, IGN, and the GIS User Community',
      maxZoom: 19
    }
  )

  osm.addTo(_map)

  L.control.layers(
    { 'Street': osm, 'Satellite': satellite },
    {},
    { position: 'topright', collapsed: false }
  ).addTo(_map)

  return _map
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

const GPS_NOISE_THRESHOLD = 1  // km/h — below this, position changes are ignored

// ── Update vehicle position ──────────────────────────────────────────────────
export function updateVehicle(data) {
  if (!data?.equip || data.lat == null || data.lng == null) return
  const { equip, lat, lng, speed, alt } = data
  const isNoise = (speed ?? 0) < GPS_NOISE_THRESHOLD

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

    _vehicles.set(equip, { marker, polyline, trail: [{ lat, lng, dist: null }], pointMarkers: [] })

    // Auto-center on very first GPS fix of the session
    if (_firstFix) {
      _map.setView([lat, lng], 15)
      _firstFix = false
    }
  }

  const v = _vehicles.get(equip)

  // Below threshold: GPS noise — freeze position, update popup only
  if (isNoise && v.trail.length > 0) {
    const last = v.trail[v.trail.length - 1]
    v.marker.setPopupContent(_popupHtml(equip, last.lat, last.lng, speed, alt, true))
    return
  }

  const prevPoint = v.trail.length > 0 ? v.trail[v.trail.length - 1] : null
  const dist = prevPoint ? _haversine(prevPoint.lat, prevPoint.lng, lat, lng) : null

  v.trail.push({ lat, lng, dist })
  v.marker.setLatLng([lat, lng])

  if (dist != null) {
    const midLat = (prevPoint.lat + lat) / 2
    const midLng = (prevPoint.lng + lng) / 2
    const pointMarker = L.circleMarker([midLat, midLng], {
      radius: 8,
      fillOpacity: 0,
      stroke: false
    }).bindTooltip(_formatDist(dist), {
      permanent: false,
      direction: 'top',
      className: 'trail-tooltip'
    }).addTo(_map)
    v.pointMarkers.push(pointMarker)
  }

  if (v.trail.length > TRAIL_MAX) {
    v.trail.shift()
    const removed = v.pointMarkers.shift()
    if (removed) removed.remove()
  }

  v.polyline.setLatLngs(v.trail.map(p => [p.lat, p.lng]))
  v.marker.setPopupContent(_popupHtml(equip, lat, lng, speed, alt, false))
}

function _popupHtml(equip, lat, lng, speed, alt, stationary) {
  return `
    <div style="min-width:140px;font-size:12px;line-height:1.7">
      <strong style="color:#00e5ff;font-size:13px">${equip}</strong><br>
      ${lat.toFixed(6)}°, ${lng.toFixed(6)}°<br>
      ${stationary
        ? `<span style="color:#e3b341;font-size:11px">⬡ Stationary (GPS noise filtered)</span>`
        : `<span style="color:#8b949e">Speed</span> ${speed} km/h
           &nbsp;·&nbsp;
           <span style="color:#8b949e">Alt</span> ${alt} m`}
    </div>`
}

// ── Pan to vehicle ───────────────────────────────────────────────────────────
export function panTo(equip) {
  const v = _vehicles.get(equip)
  if (v) _map.panTo(v.marker.getLatLng())
}

// ── Trail visibility toggle ──────────────────────────────────────────────────
export function setTrailVisible(visible) {
  _trailVisible = visible
  _vehicles.forEach(v => {
    v.polyline.setStyle({ opacity: visible ? 0.5 : 0 })
    v.pointMarkers.forEach(m => m.setOpacity(visible ? 1 : 0))
  })
}
