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
  if (!data?.equip || data.lat == null || data.lng == null) return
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
