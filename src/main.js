import './style.css'
import { connect, on }                              from './mqtt.js'
import { initMap, updateVehicle }                   from './map.js'
import { initUI, onGps, onStatus, updateConnectionBadge } from './ui.js'

initMap()
initUI()

document.getElementById('broker-label').textContent = '192.168.100.144'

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
