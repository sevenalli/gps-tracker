import './style.css'
import { connect, on, BROKER_URL }                  from './mqtt.js'
import { initMap, updateVehicle }                   from './map.js'
import { initUI, onGps, onStatus, updateConnectionBadge } from './ui.js'

initMap()
initUI()

document.getElementById('broker-label').textContent = new URL(BROKER_URL).hostname

on('gps', data => {
  updateVehicle(data)
  onGps(data)
})

on('status', data => {
  onStatus(data)
})

on('connectionChange', state => {
  updateConnectionBadge(state)
})

connect()
