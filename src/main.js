import './style.css'
import { connect, on } from './mqtt.js'

on('connectionChange', state => console.log('[mqtt] state:', state))
on('gps',    data => console.log('[gps]', data))
on('status', data => console.log('[status]', data))

connect()
