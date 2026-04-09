import './style.css'
import { connect, on } from './mqtt.js'
import { initMap, updateVehicle } from './map.js'

initMap()

on('connectionChange', state => console.log('[mqtt] state:', state))
on('gps', data => {
  console.log('[gps]', data)
  updateVehicle(data)
})

connect()
