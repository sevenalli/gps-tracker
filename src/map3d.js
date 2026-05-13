import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

const MAPTILER = import.meta.env.VITE_MAPTILER_KEY

let _map    = null
let _loaded = false
const _trails = {}   // equip → [[lng,lat], ...]

// ── Style ────────────────────────────────────────────────────────────────────
function _buildStyle() {
  if (MAPTILER) {
    return `https://api.maptiler.com/maps/hybrid/style.json?key=${MAPTILER}`
  }
  // Fallback: ESRI satellite raster (3D pitch still works, no terrain elevation)
  return {
    version: 8,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources: {
      satellite: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        ],
        tileSize: 256,
        attribution: '© Esri',
        maxzoom: 19
      }
    },
    layers: [
      { id: 'bg',        type: 'background', paint: { 'background-color': '#0d1117' } },
      { id: 'satellite', type: 'raster',     source: 'satellite' }
    ]
  }
}

// ── Init ─────────────────────────────────────────────────────────────────────
export function init3DMap(containerId, center, zoom) {
  const el = typeof containerId === 'string'
    ? document.getElementById(containerId)
    : containerId

  _map = new maplibregl.Map({
    container: el,
    style:     _buildStyle(),
    center:    center || [0, 20],
    zoom:      zoom   || 3,
    pitch:     55,
    bearing:   -15,
    antialias: true
  })

  _map.addControl(new maplibregl.NavigationControl(), 'top-right')
  _map.addControl(new maplibregl.ScaleControl(), 'bottom-left')

  _map.on('load', _onLoad)
  _map.on('error', e => console.warn('[map3d]', e.error?.message || e))

  if (!MAPTILER) _showHint(el)

  return _map
}

function _showHint(el) {
  const hint = document.createElement('div')
  hint.id = 'map3d-hint'
  hint.innerHTML = `
    <strong>3D Mode — Satellite View</strong>
    <small>
      Add <code>VITE_MAPTILER_KEY=your_key</code> to <code>.env</code><br>
      for terrain elevation + 3D buildings.<br>
      Free at <a href="https://cloud.maptiler.com" target="_blank" style="color:#00e5ff">cloud.maptiler.com</a>
    </small>`
  el.style.position = 'relative'
  el.appendChild(hint)
  setTimeout(() => hint.remove(), 8000)
}

function _onLoad() {
  _loaded = true

  if (MAPTILER) {
    // Terrain elevation
    _map.addSource('terrain', {
      type:    'raster-dem',
      url:     `https://api.maptiler.com/tiles/terrain-rgb/tiles.json?key=${MAPTILER}`,
      tileSize: 512
    })
    _map.setTerrain({ source: 'terrain', exaggeration: 1.5 })

    // Sky
    _map.addLayer({
      id:   'sky',
      type: 'sky',
      paint: {
        'sky-type':                     'atmosphere',
        'sky-atmosphere-sun':           [0, 60],
        'sky-atmosphere-sun-intensity': 12
      }
    })
  }

  // ── Trail lines ──────────────────────────────────────────────────────────
  _map.addSource('trails', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] }
  })
  _map.addLayer({
    id:     'trails-layer',
    type:   'line',
    source: 'trails',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color':     '#00e5ff',
      'line-width':     2,
      'line-opacity':   0.6
    }
  })

  // ── Vehicle markers ───────────────────────────────────────────────────────
  _map.addSource('vehicles', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] }
  })

  // Outer glow ring
  _map.addLayer({
    id:     'vehicles-ring',
    type:   'circle',
    source: 'vehicles',
    paint: {
      'circle-radius':          20,
      'circle-color':           'rgba(0,0,0,0)',
      'circle-stroke-width':    2,
      'circle-stroke-color':    'rgba(0,229,255,0.4)',
      'circle-pitch-alignment': 'map'
    }
  })

  // Core dot
  _map.addLayer({
    id:     'vehicles-dot',
    type:   'circle',
    source: 'vehicles',
    paint: {
      'circle-radius':          8,
      'circle-color':           '#00e5ff',
      'circle-stroke-width':    2,
      'circle-stroke-color':    '#ffffff',
      'circle-pitch-alignment': 'map'
    }
  })

  // Label
  _map.addLayer({
    id:     'vehicles-label',
    type:   'symbol',
    source: 'vehicles',
    layout: {
      'text-field':         ['get', 'equip'],
      'text-size':          12,
      'text-offset':        [0, -1.8],
      'text-anchor':        'bottom',
      'text-allow-overlap': true
    },
    paint: {
      'text-color':      '#e6edf3',
      'text-halo-color': 'rgba(0,0,0,0.85)',
      'text-halo-width': 2
    }
  })

  _pushGeoJSON()
}

// ── Push data to MapLibre sources ────────────────────────────────────────────
function _pushGeoJSON() {
  if (!_loaded) return

  const vehicleFeatures = Object.entries(_trails).map(([equip, coords]) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: coords[coords.length - 1] },
    properties: { equip }
  }))

  const trailFeatures = Object.entries(_trails)
    .filter(([, c]) => c.length >= 2)
    .map(([equip, coords]) => ({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: coords },
      properties: { equip }
    }))

  _map.getSource('vehicles')?.setData({ type: 'FeatureCollection', features: vehicleFeatures })
  _map.getSource('trails')?.setData({ type: 'FeatureCollection', features: trailFeatures })
}

// ── Update vehicle (called from main.js on every GPS message) ────────────────
export function update3DVehicle({ equip, lat, lng, speed }) {
  if (!equip || lat == null || lng == null) return
  if ((speed ?? 0) < 1) return

  if (!_trails[equip]) _trails[equip] = []
  _trails[equip].push([lng, lat])
  if (_trails[equip].length > 300) _trails[equip].shift()

  _pushGeoJSON()
}

// ── Sync center from Leaflet ─────────────────────────────────────────────────
export function sync3DCenter(latlng, zoom) {
  if (_map) _map.jumpTo({ center: [latlng.lng, latlng.lat], zoom })
}

export function get3DMap() { return _map }
