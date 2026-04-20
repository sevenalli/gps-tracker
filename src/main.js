import './style.css'
import { connect, on, BROKER_URL }                       from './mqtt.js'
import { initMap, updateVehicle }                        from './map.js'
import { initUI, loadVehicles, onGps, onStatus, onCanUi, updateConnectionBadge } from './ui.js'
import { initRoutes, feedPoint }                         from './routes.js'
import { initRoutePanel }                                from './routePanel.js'
import { initHistoryPanel }                              from './historyPanel.js'
import { initCanPanel, onCan }                           from './canPanel.js'
import { checkAlerts, requestNotificationPermission }    from './alerts.js'

const map = initMap()
initUI()
loadVehicles()
initRoutes(map)
initRoutePanel()
initHistoryPanel(map)
initCanPanel()
requestNotificationPermission()

document.getElementById('broker-label').textContent = new URL(BROKER_URL).hostname

on('gps', data => {
  updateVehicle(data)
  onGps(data)
  feedPoint(data)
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
