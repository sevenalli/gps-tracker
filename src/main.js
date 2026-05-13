import './style.css'
import { connect, on, BROKER_URL }                       from './mqtt.js'
import { initMap, updateVehicle }                        from './map.js'
import { initUI, loadVehicles, onGps, onStatus, onCanUi, updateConnectionBadge } from './ui.js'
import { initRoutes, feedPoint }                         from './routes.js'
import { initRoutePanel }                                from './routePanel.js'
import { initHistoryPanel }                              from './historyPanel.js'
import { initCanPanel, onCan }                           from './canPanel.js'
import { checkAlerts, requestNotificationPermission }    from './alerts.js'
import { init3DMap, update3DVehicle, sync3DCenter }      from './map3d.js'

const map = initMap()
initUI()
loadVehicles()
initRoutes(map)
initRoutePanel()
initHistoryPanel(map)
initCanPanel()
requestNotificationPermission()

document.getElementById('broker-label').textContent = new URL(BROKER_URL).hostname

// ── 3D map toggle ────────────────────────────────────────────────────────────
let _map3d     = null
let _is3D      = false
const _btn3d   = document.getElementById('map3d-btn')
const _mapDiv  = document.getElementById('map')
const _map3dDiv = document.getElementById('map3d')

_btn3d.addEventListener('click', () => {
  _is3D = !_is3D
  _btn3d.classList.toggle('active', _is3D)

  if (_is3D) {
    _mapDiv.style.display  = 'none'
    _map3dDiv.style.display = 'block'

    if (!_map3d) {
      const center = map.getCenter()
      const zoom   = map.getZoom()
      _map3d = init3DMap('map3d', [center.lng, center.lat], zoom)
    } else {
      const center = map.getCenter()
      sync3DCenter(center, map.getZoom())
    }
  } else {
    _mapDiv.style.display  = 'block'
    _map3dDiv.style.display = 'none'
  }
})

on('gps', data => {
  updateVehicle(data)
  onGps(data)
  feedPoint(data)
  update3DVehicle(data)
})

on('status', data => {
  onStatus(data)
})

on('can', data => {
  onCan(data)
  onCanUi(data)
  checkAlerts(data)
})

on('connectionChange', state => {
  updateConnectionBadge(state)
})

connect()
