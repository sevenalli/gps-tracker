import mqtt from 'mqtt'

export const BROKER_URL = 'ws://192.168.100.44:9001/mqtt'
export const TRAIL_MAX  = 50

// ── Tiny event emitter ──────────────────────────────────────────────────────
const _listeners = {}

export function on(event, fn) {
  if (!_listeners[event]) _listeners[event] = []
  _listeners[event].push(fn)
}

function _emit(event, data) {
  _listeners[event]?.forEach(fn => fn(data))
}

// ── Connection state ────────────────────────────────────────────────────────
let _state = 'disconnected'
export function getState() { return _state }

// ── Connect ─────────────────────────────────────────────────────────────────
export function connect() {
  const client = mqtt.connect(BROKER_URL)

  client.on('connect', () => {
    _state = 'connected'
    _emit('connectionChange', _state)
    client.subscribe('Depa/+/GPS',      err => { if (err) console.error('[mqtt] subscribe GPS failed', err) })
    client.subscribe('Depa/+/STATUS',   err => { if (err) console.error('[mqtt] subscribe STATUS failed', err) })
    client.subscribe('Depa/+/CAN_DATA', err => { if (err) console.error('[mqtt] subscribe CAN_DATA failed', err) })
  })

  client.on('reconnect', () => {
    _state = 'connecting'
    _emit('connectionChange', _state)
  })

  client.on('error', () => {
    _state = 'disconnected'
    _emit('connectionChange', _state)
  })

  client.on('offline', () => {
    _state = 'disconnected'
    _emit('connectionChange', _state)
  })

  client.on('close', () => {
    _state = 'disconnected'
    _emit('connectionChange', _state)
  })

  client.on('message', (topic, payload) => {
    let data
    try { data = JSON.parse(payload.toString()) } catch { return }

    const parts = topic.split('/')
    const equip = parts[1]
    const type  = parts[2].toLowerCase()

    data = { ...data, equip, speed: data.spd ?? data.speed }

    if (type === 'gps')          _emit('gps', data)
    else if (type === 'status')  _emit('status', data)
    else if (type === 'can_data') _emit('can', { ...data, equip })
  })
}
