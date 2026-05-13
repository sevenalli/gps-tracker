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

// ── Binary CAN_DATA decoder (mirrors broker_decoder.py) ─────────────────────
const _SPN_FIELD = {
  190: 'rpm', 513: 'atorq', 512: 'dtorq', 899: 'tm',
  91:  'ped', 92:  'load',  183: 'fr',    175: 'th',
  110: 'ct',  174: 'ft',    102: 'ip',    105: 'it',
  100: 'op',  108: 'bp',    168: 'bv',    974: 'adp',
  1716:'rp',  975: 'wf',    84:  'spd',
}

function _decodeBinaryCan(buf) {
  // buf may be a Buffer (Node) or Uint8Array (browser)
  const view = new DataView(buf.buffer ?? buf, buf.byteOffset ?? 0, buf.byteLength)
  if (buf.byteLength < 4) return null
  const sigCount = view.getUint8(3)
  if (buf.byteLength < 4 + sigCount * 6) return null
  const out = {}
  for (let i = 0; i < sigCount; i++) {
    const off   = 4 + i * 6
    const spn   = view.getUint16(off, false)       // big-endian
    const value = view.getFloat32(off + 2, false)  // big-endian
    if (!Number.isFinite(value)) continue
    const field = _SPN_FIELD[spn]
    if (field) out[field] = value
  }
  return out
}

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
    const parts = topic.split('/')
    const equip = parts[1]
    const type  = parts[2].toLowerCase()

    if (type === 'can_data') {
      const can = _decodeBinaryCan(payload)
      if (can) _emit('can', { ...can, equip })
      return
    }

    let data
    try { data = JSON.parse(payload.toString()) } catch { return }
    data = { ...data, equip, speed: data.spd ?? data.speed }

    if (type === 'gps')         _emit('gps', data)
    else if (type === 'status') _emit('status', data)
  })
}
