// Real-time CAN alert rules — mirrors thresholds defined in canPanel.js
const RULES = [
  { key:'rpm',  name:'Engine Speed',      unit:'rpm', crit:2700,  warn:2400  },
  { key:'ct',   name:'Coolant Temp',      unit:'°C',  crit:105,   warn:95    },
  { key:'op',   name:'Oil Pressure',      unit:'kPa', critLo:80,  warnLo:150 },
  { key:'bv',   name:'Battery Voltage',   unit:'V',   critLo:11,  warnLo:11.5},
  { key:'adp',  name:'Air Filter ΔP',     unit:'kPa', crit:20,    warn:15    },
  { key:'ft',   name:'Fuel Temp',         unit:'°C',  crit:85,    warn:70    },
  { key:'load', name:'Engine Load',       unit:'%',   crit:95,    warn:85    },
  { key:'wf',   name:'Water in Fuel',     unit:'',    alertVal:1             },
]

const _cooldown = {}   // key → last alert timestamp

export function checkAlerts(data) {
  const now = Date.now()
  for (const rule of RULES) {
    const raw = data[rule.key]
    if (raw == null) continue
    const val = Number(raw)

    let severity = null, label = ''

    if (rule.alertVal !== undefined && val === rule.alertVal) {
      severity = 'crit'; label = 'DETECTED'
    } else if (rule.critLo !== undefined && val <= rule.critLo) {
      severity = 'crit'; label = `${val} ${rule.unit} ≤ ${rule.critLo}`
    } else if (rule.warnLo !== undefined && val <= rule.warnLo) {
      severity = 'warn'; label = `${val} ${rule.unit} ≤ ${rule.warnLo}`
    } else if (rule.crit !== undefined && val >= rule.crit) {
      severity = 'crit'; label = `${val} ${rule.unit} ≥ ${rule.crit}`
    } else if (rule.warn !== undefined && val >= rule.warn) {
      severity = 'warn'; label = `${val} ${rule.unit} ≥ ${rule.warn}`
    }

    if (!severity) continue
    if (_cooldown[rule.key] && now - _cooldown[rule.key] < 60_000) continue
    _cooldown[rule.key] = now

    _showToast(rule.name, label, severity)
    _tryBrowserNotification(rule.name, label, severity)
  }
}

function _showToast(name, label, severity) {
  const container = _getContainer()
  const toast = document.createElement('div')
  toast.className = `alert-toast alert-toast--${severity}`
  toast.innerHTML = `
    <span class="alert-icon">${severity === 'crit' ? '⚠' : '!'}</span>
    <div class="alert-body">
      <div class="alert-name">${name}</div>
      <div class="alert-val">${label}</div>
    </div>
    <button class="alert-close" aria-label="Dismiss">✕</button>
  `
  toast.querySelector('.alert-close').addEventListener('click', () => _dismiss(toast))
  container.appendChild(toast)

  // Auto-dismiss after 8 s
  setTimeout(() => _dismiss(toast), 8_000)
}

function _dismiss(toast) {
  toast.classList.add('alert-toast--out')
  setTimeout(() => toast.remove(), 300)
}

function _tryBrowserNotification(name, label, severity) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  new Notification(`${severity === 'crit' ? '⚠ CRITICAL' : '! Warning'}: ${name}`, { body: label })
}

function _getContainer() {
  let c = document.getElementById('alert-container')
  if (!c) {
    c = document.createElement('div')
    c.id = 'alert-container'
    document.body.appendChild(c)
  }
  return c
}

// Request browser notification permission once on load
export function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission()
  }
}
