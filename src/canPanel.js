const API = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:3001'

// ── Gauge geometry ────────────────────────────────────────────────────────────
const CX = 50, CY = 42, R = 33
const ARC_LEN = (270 / 360) * 2 * Math.PI * R

const ARC_PATH = (() => {
  const r = d => d * Math.PI / 180
  const sx = (CX + R * Math.cos(r(135))).toFixed(2)
  const sy = (CY + R * Math.sin(r(135))).toFixed(2)
  const ex = (CX + R * Math.cos(r(45))).toFixed(2)
  const ey = (CY + R * Math.sin(r(45))).toFixed(2)
  return `M ${sx} ${sy} A ${R} ${R} 0 1 1 ${ex} ${ey}`
})()

// ── Signal definitions ────────────────────────────────────────────────────────
const GAUGES = [
  { key:'rpm',  name:'Engine Speed',     unit:'rpm', min:0,   max:3000, warn:2400,   crit:2700  },
  { key:'atorq',name:'Actual Torque',    unit:'%',   min:0,   max:100                           },
  { key:'dtorq',name:'Demand Torque',    unit:'%',   min:0,   max:100                           },
  { key:'load', col:'load_pct', name:'Engine Load', unit:'%', min:0, max:100, warn:85, crit:95  },
  { key:'ped',  name:'Pedal Position',   unit:'%',   min:0,   max:100                           },
  { key:'fr',   name:'Fuel Rate',        unit:'L/h', min:0,   max:60                            },
  { key:'th',   name:'Throttle',         unit:'%',   min:0,   max:100                           },
  { key:'op',   name:'Oil Pressure',     unit:'kPa', min:0,   max:700, warnLo:150, critLo:80    },
  { key:'rp',   name:'Rail Pressure',    unit:'MPa', min:0,   max:200                           },
  { key:'bp',   name:'Boost Pressure',   unit:'kPa', min:0,   max:300                           },
  { key:'ip',   name:'Intake Pressure',  unit:'kPa', min:0,   max:300                           },
  { key:'adp',  name:'Air Filter ΔP',    unit:'kPa', min:0,   max:25,  warn:15,    crit:20      },
  { key:'ct',   name:'Coolant Temp',     unit:'°C',  min:40,  max:120, warn:95,    crit:105     },
  { key:'ft',   name:'Fuel Temp',        unit:'°C',  min:-20, max:100, warn:70,    crit:85      },
  { key:'ic',   name:'Intercooler Temp', unit:'°C',  min:-20, max:100, warn:65,    crit:80      },
  { key:'it',   name:'Intake Temp',      unit:'°C',  min:-20, max:80,  warn:50,    crit:65      },
  { key:'bv',   name:'Battery Voltage',  unit:'V',   min:10,  max:32,  warnLo:11.5,critLo:11   },
]

const ENUMS = [
  { key:'tm', name:'Torque Mode',  labels:{0:'No Req',1:'Operator',2:'Idle Gov',3:'A/C Fan'} },
  { key:'is', col:'is_on', name:'Low Idle Sw', labels:{0:'OFF',1:'ON'} },
  { key:'wf', name:'Water / Fuel', labels:{0:'Clear',1:'WATER!'}, alert:1 },
  { key:'es', name:'Engine State', labels:{0:'Off',1:'Starting',2:'Running',3:'Stopping'} },
]

const ALL_SIGS = [...GAUGES, ...ENUMS]

// ── State ─────────────────────────────────────────────────────────────────────
let _collapsed   = true
let _historyMode = false
let _loading     = false
let _rows        = []          // last loaded history rows

import { getSelectedEquip } from './ui.js'

// ── Public API ────────────────────────────────────────────────────────────────
export function initCanPanel() {
  _build()
  _buildModal()
  document.getElementById('can-topbar-btn')?.addEventListener('click', _open)
}

export function onCan(data) {
  document.getElementById('can-panel')?.classList.remove('no-data')
  if (!_historyMode) { _updateGauges(data); _updateEnums(data) }
}

// ── Panel DOM ─────────────────────────────────────────────────────────────────
function _build() {
  const panel = document.createElement('div')
  panel.id = 'can-panel'
  panel.classList.add('no-data')
  panel.innerHTML = `
    <div id="can-panel-header">
      <div class="can-header-left">
        <span class="can-dot"></span>
        <span>ENGINE DATA</span>
      </div>
      <div class="can-header-tabs">
        <button class="can-tab can-tab--active" data-tab="live">LIVE</button>
        <button class="can-tab" data-tab="hist">HISTORY</button>
      </div>
      <button id="can-panel-toggle" aria-label="Toggle">▲</button>
    </div>
    <div id="can-panel-body" class="collapsed">
      <div id="can-live-view">
        <div id="can-grid">
          ${GAUGES.map(_gaugeCardHtml).join('')}
          ${ENUMS.map(_enumCardHtml).join('')}
        </div>
      </div>
      <div id="can-hist-view" style="display:none">
        <div id="can-hist-controls">
          <label class="can-ctrl-label">Range</label>
          <select id="can-hist-range">
            <option value="-1h">Last 1 h</option>
            <option value="-6h">Last 6 h</option>
            <option value="-12h" selected>Last 12 h</option>
            <option value="-24h">Last 24 h</option>
            <option value="-7d">Last 7 days</option>
            <option value="-30d">Last 30 days</option>
          </select>
          <label class="can-ctrl-label">Points</label>
          <select id="can-hist-limit">
            <option value="300">300</option>
            <option value="600" selected>600</option>
            <option value="1000">1 000</option>
            <option value="5000">5 000</option>
            <option value="10000">10 000</option>
            <option value="50000">50 000</option>
            <option value="100000">100 000</option>
          </select>
          <button id="can-hist-load">Load</button>
          <button id="can-hist-export-csv" title="Export CSV">↓ CSV</button>
          <span id="can-hist-status"></span>
        </div>
        <div id="can-hist-grid"></div>
      </div>
    </div>`
  document.body.appendChild(panel)

  panel.querySelector('#can-panel-header').addEventListener('click', e => {
    if (e.target.closest('.can-tab, #can-panel-toggle')) return
    _toggleCollapse()
  })
  panel.querySelector('#can-panel-toggle').addEventListener('click', _toggleCollapse)
  panel.querySelectorAll('.can-tab').forEach(b =>
    b.addEventListener('click', () => _switchTab(b.dataset.tab))
  )
  panel.querySelector('#can-hist-load').addEventListener('click', _loadHistory)
  panel.querySelector('#can-hist-export-csv').addEventListener('click', _exportCsv)
}

function _gaugeCardHtml(sig) {
  const al = ARC_LEN.toFixed(2)
  return `
    <div class="can-card" data-key="${sig.key}">
      <svg viewBox="0 0 100 70" class="can-gauge" aria-hidden="true">
        <path d="${ARC_PATH}" class="gauge-bg" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="${ARC_PATH}" class="gauge-fill" stroke-width="7" fill="none" stroke-linecap="round"
              stroke-dasharray="0 ${al}" data-arc="${al}"/>
        <text x="${CX}" y="40" class="gauge-val" text-anchor="middle" dominant-baseline="middle">—</text>
        <text x="${CX}" y="57" class="gauge-unit" text-anchor="middle">${sig.unit}</text>
      </svg>
      <div class="can-name">${sig.name}</div>
    </div>`
}

function _enumCardHtml(sig) {
  return `
    <div class="can-card can-card--enum" data-key="${sig.key}">
      <div class="can-enum-icon">⬡</div>
      <div class="can-enum-val">—</div>
      <div class="can-name">${sig.name}</div>
    </div>`
}

// ── Expand modal DOM ──────────────────────────────────────────────────────────
function _buildModal() {
  const el = document.createElement('div')
  el.id = 'can-chart-modal'
  el.innerHTML = `
    <div id="can-chart-box">
      <div id="can-chart-titlebar">
        <span id="can-chart-title"></span>
        <div id="can-chart-compare-wrap">
          <label class="can-ctrl-label">+ Compare</label>
          <select id="can-chart-compare">
            <option value="">—</option>
          </select>
        </div>
        <button id="can-chart-close" aria-label="Close">✕</button>
      </div>
      <div id="can-chart-wrap">
        <svg id="can-chart-svg" preserveAspectRatio="none"></svg>
        <div id="can-crosshair" style="display:none">
          <div id="can-crosshair-line"></div>
          <div id="can-crosshair-tip"></div>
        </div>
      </div>
      <div id="can-chart-footer">
        <span id="can-chart-range-label"></span>
        <div id="can-chart-legend"></div>
      </div>
    </div>`
  document.body.appendChild(el)

  el.addEventListener('click', e => { if (e.target === el) _closeModal() })
  el.querySelector('#can-chart-close').addEventListener('click', _closeModal)
  document.addEventListener('keydown', e => { if (e.key === 'Escape') _closeModal() })
}

// ── Panel open / collapse / tab ───────────────────────────────────────────────
function _open() { if (_collapsed) _toggleCollapse() }

function _toggleCollapse() {
  _collapsed = !_collapsed
  document.getElementById('can-panel-body').classList.toggle('collapsed', _collapsed)
  document.getElementById('can-panel-toggle').textContent = _collapsed ? '▲' : '▼'
  document.getElementById('can-topbar-btn')?.classList.toggle('active', !_collapsed)
}

function _switchTab(tab) {
  _historyMode = tab === 'hist'
  document.querySelectorAll('.can-tab').forEach(b =>
    b.classList.toggle('can-tab--active', b.dataset.tab === tab)
  )
  document.getElementById('can-live-view').style.display  = _historyMode ? 'none'  : 'block'
  document.getElementById('can-hist-view').style.display  = _historyMode ? 'block' : 'none'
  document.getElementById('can-panel-body').classList.toggle('can-hist-mode', _historyMode)
  if (_collapsed) _toggleCollapse()
}

// ── Live gauges ───────────────────────────────────────────────────────────────
function _updateGauges(data) {
  for (const sig of GAUGES) {
    const val = data[sig.key]; if (val == null) continue
    const card = document.querySelector(`#can-grid [data-key="${sig.key}"]`); if (!card) continue
    const frac = Math.max(0, Math.min(1, (val - sig.min) / (sig.max - sig.min)))
    const fill = card.querySelector('.gauge-fill')
    const al   = parseFloat(fill.dataset.arc)
    const color = _color(sig, val)
    fill.setAttribute('stroke-dasharray', `${(frac * al).toFixed(2)} ${al}`)
    fill.style.stroke = color
    const valEl = card.querySelector('.gauge-val')
    valEl.style.fill  = color
    valEl.textContent = _fmt(val)
    card.style.setProperty('--card-accent', color)
  }
}

function _updateEnums(data) {
  for (const sig of ENUMS) {
    const val = data[sig.key]; if (val == null) continue
    const card = document.querySelector(`#can-grid [data-key="${sig.key}"]`); if (!card) continue
    const label   = sig.labels?.[val] ?? String(val)
    const isAlert = sig.alert !== undefined && val === sig.alert
    const color   = isAlert ? '#f85149' : val > 0 ? 'var(--accent)' : 'var(--text-muted)'
    card.querySelector('.can-enum-val').textContent  = label
    card.querySelector('.can-enum-val').style.color  = color
    card.querySelector('.can-enum-icon').style.color = color
    card.style.setProperty('--card-accent', color)
  }
}

// ── History fetch ─────────────────────────────────────────────────────────────
async function _loadHistory() {
  if (_loading) return
  const equip = getSelectedEquip()
  if (!equip) { _setHistStatus('Select a vehicle first', 'warn'); return }

  const from  = document.getElementById('can-hist-range').value
  const limit = document.getElementById('can-hist-limit').value
  _loading = true
  _setHistStatus('Loading…', 'info')

  try {
    const res  = await fetch(`${API}/api/history/can?equip=${equip}&from=${from}&limit=${limit}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    _rows = await res.json()
    if (!_rows.length) { _setHistStatus('No data in this range', 'warn'); _loading = false; return }
    _renderSparklines(_rows)
    _setHistStatus(`${_rows.length} records · ${_fmtRange(_rows)}`, 'ok')
  } catch (e) {
    _setHistStatus(`Error: ${e.message}`, 'error')
  }
  _loading = false
}

// ── Sparkline grid ────────────────────────────────────────────────────────────
function _renderSparklines(rows) {
  const grid = document.getElementById('can-hist-grid')
  grid.innerHTML = ALL_SIGS.map(sig => _sparkCard(sig, rows)).join('')

  grid.querySelectorAll('.can-hist-card').forEach(card => {
    card.addEventListener('click', () => {
      const key = card.dataset.sigkey
      const sig = ALL_SIGS.find(s => s.key === key)
      if (sig) _openModal(sig, rows)
    })
  })
}

function _sparkCard(sig, rows) {
  const dbCol    = sig.col ?? sig.key
  const vals     = rows.map(r => r[dbCol])
  const times    = rows.map(r => new Date(r.time).getTime())
  const validVals = vals.filter(v => v != null && isFinite(v))
  if (!validVals.length) return ''

  const lastVal  = vals[vals.length - 1]
  const minVal   = Math.min(...validVals)
  const maxVal   = Math.max(...validVals)
  const color    = GAUGES.includes(sig) ? _color(sig, lastVal ?? 0) : 'var(--accent)'
  const lastLabel = sig.labels
    ? (sig.labels[lastVal] ?? String(lastVal ?? '—'))
    : (lastVal != null ? _fmt(lastVal) : '—')

  return `
    <div class="can-hist-card" data-sigkey="${sig.key}" title="Click to expand">
      <div class="can-hist-card-header">
        <span class="can-hist-sig-name">${sig.name}</span>
        <span class="can-hist-last" style="color:${color}">${lastLabel}<span class="can-hist-unit"> ${sig.unit ?? ''}</span></span>
      </div>
      ${_buildSparkSvg(times, vals, sig, 200, 44, color)}
      <div class="can-hist-minmax">
        <span>${sig.labels ? '' : `min ${_fmt(minVal)}`}</span>
        <span class="can-expand-hint">click to expand</span>
        <span>${sig.labels ? '' : `max ${_fmt(maxVal)}`}</span>
      </div>
    </div>`
}

function _buildSparkSvg(times, vals, sig, W, H, color) {
  const pairs = times.map((t, i) => [t, vals[i]]).filter(([, v]) => v != null && isFinite(v))
  if (pairs.length < 2) return `<svg viewBox="0 0 ${W} ${H}" class="can-spark"></svg>`

  const { tx, ty, vMin, vMax } = _scales(pairs, sig, W, H, 0.06)
  const pts      = pairs.map(([t, v]) => `${tx(t).toFixed(1)},${ty(v).toFixed(1)}`).join(' ')
  const linePts  = pairs.map(([t, v]) => `${tx(t).toFixed(1)},${ty(v).toFixed(1)}`).join(' L ')
  const areaPath = `M ${tx(pairs[0][0]).toFixed(1)},${H} L ${linePts} L ${tx(pairs[pairs.length-1][0]).toFixed(1)},${H} Z`
  const gid      = `sg${sig.key}`
  const isEnum   = !!sig.labels
  const lc       = isEnum ? 'stroke-linecap="square" stroke-linejoin="miter"' : 'stroke-linecap="round" stroke-linejoin="round"'

  let thresh = ''
  if (sig.warn   != null) thresh += `<line x1="0" y1="${ty(sig.warn).toFixed(1)}"   x2="${W}" y2="${ty(sig.warn).toFixed(1)}"   stroke="#e3b341" stroke-width="0.6" stroke-dasharray="3 2" opacity="0.7"/>`
  if (sig.crit   != null) thresh += `<line x1="0" y1="${ty(sig.crit).toFixed(1)}"   x2="${W}" y2="${ty(sig.crit).toFixed(1)}"   stroke="#f85149" stroke-width="0.6" stroke-dasharray="3 2" opacity="0.7"/>`
  if (sig.warnLo != null) thresh += `<line x1="0" y1="${ty(sig.warnLo).toFixed(1)}" x2="${W}" y2="${ty(sig.warnLo).toFixed(1)}" stroke="#e3b341" stroke-width="0.6" stroke-dasharray="3 2" opacity="0.7"/>`
  if (sig.critLo != null) thresh += `<line x1="0" y1="${ty(sig.critLo).toFixed(1)}" x2="${W}" y2="${ty(sig.critLo).toFixed(1)}" stroke="#f85149" stroke-width="0.6" stroke-dasharray="3 2" opacity="0.7"/>`

  return `
    <svg viewBox="0 0 ${W} ${H}" class="can-spark" aria-hidden="true">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.2"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#${gid})"/>
      ${thresh}
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5" ${lc}/>
    </svg>`
}

// ── Expanded chart modal ──────────────────────────────────────────────────────
let _modalSig  = null
let _modalRows = null

function _openModal(sig, rows) {
  const dbCol = sig.col ?? sig.key
  const vals  = rows.map(r => r[dbCol])
  const times = rows.map(r => new Date(r.time).getTime())
  const pairs = times.map((t, i) => [t, vals[i]]).filter(([, v]) => v != null && isFinite(v))
  if (pairs.length < 2) return

  _modalSig  = sig
  _modalRows = rows

  const color = GAUGES.includes(sig) ? _color(sig, pairs[pairs.length - 1][1]) : 'var(--accent)'

  document.getElementById('can-chart-title').textContent = `${sig.name}${sig.unit ? '  (' + sig.unit + ')' : ''}`
  document.getElementById('can-chart-range-label').textContent = _fmtRange(rows)

  // Populate compare dropdown (all signals except current)
  const sel = document.getElementById('can-chart-compare')
  sel.innerHTML = '<option value="">—</option>' +
    ALL_SIGS.filter(s => s.key !== sig.key).map(s =>
      `<option value="${s.key}">${s.name}${s.unit ? ' (' + s.unit + ')' : ''}</option>`
    ).join('')
  sel.value = ''
  sel.onchange = () => _redrawWithCompare(sig, pairs, color, rows)

  _drawFullChart(sig, pairs, color, null, null)
  _attachCrosshair(sig, pairs, color, null, null)
  _buildLegend(sig, color, null, null)

  document.getElementById('can-chart-modal').classList.add('open')
}

function _redrawWithCompare(sig, pairs, color, rows) {
  const sel    = document.getElementById('can-chart-compare')
  const key2   = sel.value
  const sig2   = key2 ? ALL_SIGS.find(s => s.key === key2) : null
  const pairs2 = sig2 ? (() => {
    const col2 = sig2.col ?? sig2.key
    return rows.map((r, i) => [new Date(r.time).getTime(), r[col2]])
      .filter(([, v]) => v != null && isFinite(v))
  })() : null

  _drawFullChart(sig, pairs, color, sig2, pairs2)
  _attachCrosshair(sig, pairs, color, sig2, pairs2)
  _buildLegend(sig, color, sig2, pairs2)
}

function _closeModal() {
  document.getElementById('can-chart-modal').classList.remove('open')
  document.getElementById('can-crosshair').style.display = 'none'
}

// Chart layout constants
const ML = 52, MR = 16, MT = 14, MB = 34   // margins: left, right, top, bottom
const CW = 700, CH = 280                    // total SVG size
const PW = CW - ML - MR                    // plot width
const PH = CH - MT - MB                    // plot height

function _drawFullChart(sig, pairs, color, sig2, pairs2) {
  const COLOR2 = '#e3b341'
  const svg = document.getElementById('can-chart-svg')
  // Right margin grows when compare is active to fit right Y axis
  const mr = pairs2 ? 52 : MR
  const pw  = CW - ML - mr
  svg.setAttribute('viewBox', `0 0 ${CW} ${CH}`)

  const { tx, ty, vMin, vMax } = _scales(pairs, sig, pw, PH, 0)

  const yTicks = _niceTicks(vMin, vMax, 5)
  const t0 = pairs[0][0], t1 = pairs[pairs.length - 1][0]
  const xTicks = _timeTicks(t0, t1, 6)

  const gid    = `mfg${sig.key}`
  const clipId = `mclip${sig.key}`
  const isEnum = !!sig.labels

  const gridH = yTicks.map(v => {
    const y = (MT + ty(v)).toFixed(1)
    return `<line x1="${ML}" y1="${y}" x2="${ML + pw}" y2="${y}" stroke="#21262d" stroke-width="1"/>`
  }).join('')

  const yLabels = yTicks.map(v => {
    const y = (MT + ty(v)).toFixed(1)
    const label = isEnum ? (sig.labels?.[v] ?? v) : _fmt(v)
    return `<text x="${ML - 6}" y="${y}" text-anchor="end" dominant-baseline="middle" class="chart-tick">${label}</text>`
  }).join('')

  const xLabels = xTicks.map(t => {
    const x = (ML + tx(t)).toFixed(1)
    return `<text x="${x}" y="${CH - 6}" text-anchor="middle" class="chart-tick">${_fmtTime(t)}</text>`
  }).join('')

  const linePts  = pairs.map(([t, v]) => `${(ML + tx(t)).toFixed(1)},${(MT + ty(v)).toFixed(1)}`).join(' L ')
  const areaPath = `M ${ML},${MT + PH} L ${linePts} L ${(ML + tx(pairs[pairs.length-1][0])).toFixed(1)},${MT + PH} Z`

  const _tl = (val, stroke) => {
    const y = (MT + ty(val)).toFixed(1)
    return `<line x1="${ML}" y1="${y}" x2="${ML + pw}" y2="${y}" stroke="${stroke}" stroke-width="1" stroke-dasharray="5 3" opacity="0.8"/>`
  }
  let thresh = ''
  if (sig.warn   != null) thresh += _tl(sig.warn,   '#e3b341')
  if (sig.crit   != null) thresh += _tl(sig.crit,   '#f85149')
  if (sig.warnLo != null) thresh += _tl(sig.warnLo, '#e3b341')
  if (sig.critLo != null) thresh += _tl(sig.critLo, '#f85149')

  const lc = isEnum ? 'stroke-linecap="square" stroke-linejoin="miter"' : 'stroke-linecap="round" stroke-linejoin="round"'

  // Second signal overlay
  let compareSvg = '', rightAxisSvg = '', gradDefs2 = ''
  if (pairs2 && pairs2.length >= 2) {
    const { tx: tx2, ty: ty2, vMin: vMin2, vMax: vMax2 } = _scales(pairs2, sig2, pw, PH, 0)
    const linePts2 = pairs2.map(([t, v]) => `${(ML + tx2(t)).toFixed(1)},${(MT + ty2(v)).toFixed(1)}`).join(' L ')
    const gid2 = `mfg2${sig2.key}`
    const areaPath2 = `M ${ML},${MT + PH} L ${linePts2} L ${(ML + tx2(pairs2[pairs2.length-1][0])).toFixed(1)},${MT + PH} Z`
    gradDefs2 = `<linearGradient id="${gid2}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${COLOR2}" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="${COLOR2}" stop-opacity="0"/>
    </linearGradient>`
    compareSvg = `
      <path d="${areaPath2}" fill="url(#${gid2})"/>
      <polyline points="${linePts2}" fill="none" stroke="${COLOR2}" stroke-width="1.5" stroke-dasharray="6 3" stroke-linecap="round"/>`
    const yTicks2  = _niceTicks(vMin2, vMax2, 5)
    const isEnum2  = !!sig2.labels
    const rx = ML + pw + 6
    rightAxisSvg = yTicks2.map(v => {
      const y = (MT + ty2(v)).toFixed(1)
      const label = isEnum2 ? (sig2.labels?.[v] ?? v) : _fmt(v)
      return `<text x="${rx}" y="${y}" text-anchor="start" dominant-baseline="middle" class="chart-tick" style="fill:${COLOR2}">${label}</text>`
    }).join('')
    // store sig2 scales
    svg._pairs2 = pairs2; svg._tx2 = tx2; svg._ty2 = ty2; svg._sig2 = sig2
  } else {
    svg._pairs2 = null
  }

  svg.innerHTML = `
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%"   stop-color="${color}" stop-opacity="0.25"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0.01"/>
      </linearGradient>
      ${gradDefs2}
      <clipPath id="${clipId}">
        <rect x="${ML}" y="${MT}" width="${pw}" height="${PH}"/>
      </clipPath>
    </defs>
    ${gridH}
    <line x1="${ML}" y1="${MT}" x2="${ML}" y2="${MT + PH}" stroke="#30363d" stroke-width="1"/>
    <line x1="${ML}" y1="${MT + PH}" x2="${ML + pw}" y2="${MT + PH}" stroke="#30363d" stroke-width="1"/>
    <g clip-path="url(#${clipId})">
      <path d="${areaPath}" fill="url(#${gid})"/>
      ${thresh}
      <polyline points="${linePts}" fill="none" stroke="${color}" stroke-width="2" ${lc}/>
      ${compareSvg}
    </g>
    ${yLabels}
    ${rightAxisSvg}
    ${xLabels}
    <rect id="can-chart-overlay" x="${ML}" y="${MT}" width="${pw}" height="${PH}"
          fill="transparent" style="cursor:crosshair"/>
  `
  svg._pairs = pairs; svg._tx = tx; svg._ty = ty
  svg._ML = ML; svg._MT = MT; svg._PW = pw; svg._PH = PH
}

function _attachCrosshair(sig, pairs, color, sig2, pairs2) {
  const COLOR2 = '#e3b341'
  const svg    = document.getElementById('can-chart-svg')
  const xhair  = document.getElementById('can-crosshair')
  const line   = document.getElementById('can-crosshair-line')
  const tip    = document.getElementById('can-crosshair-tip')

  // Remove old listener by replacing the overlay
  const oldOverlay = svg.querySelector('#can-chart-overlay')
  if (!oldOverlay) return
  const overlay = oldOverlay.cloneNode(true)
  oldOverlay.replaceWith(overlay)

  overlay.addEventListener('mousemove', e => {
    const rect  = svg.getBoundingClientRect()
    const pw    = svg._PW
    const scaleX = CW / rect.width
    const plotX = (e.clientX - rect.left) * scaleX - ML
    if (plotX < 0 || plotX > pw) { xhair.style.display = 'none'; return }

    const t0 = pairs[0][0], t1 = pairs[pairs.length - 1][0]
    const tHover = t0 + (plotX / pw) * (t1 - t0)

    const nearest = pairs.reduce((best, p) =>
      Math.abs(p[0] - tHover) < Math.abs(best[0] - tHover) ? p : best, pairs[0])
    const [t, v] = nearest
    const px = ML + svg._tx(t)

    line.style.left = `${px / CW * 100}%`

    const label1 = sig.labels ? (sig.labels[v] ?? String(v)) : `${_fmt(v)} ${sig.unit ?? ''}`
    let html = `<span style="color:${color}">${sig.name}: ${label1}</span>`

    if (svg._pairs2 && pairs2) {
      const n2 = pairs2.reduce((best, p) =>
        Math.abs(p[0] - tHover) < Math.abs(best[0] - tHover) ? p : best, pairs2[0])
      const label2 = svg._sig2.labels ? (svg._sig2.labels[n2[1]] ?? String(n2[1])) : `${_fmt(n2[1])} ${svg._sig2.unit ?? ''}`
      html += `<br><span style="color:${COLOR2}">${svg._sig2.name}: ${label2}</span>`
    }

    html += `<br><span style="color:#8b949e">${_fmtTimeFull(t)}</span>`
    tip.innerHTML = html

    const tipLeft = px / CW * 100
    tip.style.left  = tipLeft > 70 ? 'auto' : `${tipLeft + 1}%`
    tip.style.right = tipLeft > 70 ? `${(1 - px / CW) * 100 + 1}%` : 'auto'
    xhair.style.display = 'block'
  })
  overlay.addEventListener('mouseleave', () => { xhair.style.display = 'none' })
}

function _buildLegend(sig, color, sig2, pairs2) {
  const COLOR2 = '#e3b341'
  const leg    = document.getElementById('can-chart-legend')
  const items  = []
  items.push(`<span class="chart-legend-item"><span class="chart-legend-dash" style="background:${color}"></span>${sig.name}</span>`)
  if (sig2 && pairs2) items.push(`<span class="chart-legend-item"><span class="chart-legend-dash" style="background:${COLOR2};opacity:0.8;border-top:2px dashed ${COLOR2}"></span>${sig2.name}</span>`)
  if (sig.warn   != null) items.push(`<span class="chart-legend-item"><span class="chart-legend-dash" style="background:#e3b341"></span>Warn ≥${sig.warn}</span>`)
  if (sig.crit   != null) items.push(`<span class="chart-legend-item"><span class="chart-legend-dash" style="background:#f85149"></span>Crit ≥${sig.crit}</span>`)
  if (sig.warnLo != null) items.push(`<span class="chart-legend-item"><span class="chart-legend-dash" style="background:#e3b341"></span>Warn ≤${sig.warnLo}</span>`)
  if (sig.critLo != null) items.push(`<span class="chart-legend-item"><span class="chart-legend-dash" style="background:#f85149"></span>Crit ≤${sig.critLo}</span>`)
  leg.innerHTML = items.join('')
}

// ── Scale helpers ─────────────────────────────────────────────────────────────
function _scales(pairs, sig, W, H, padFrac = 0.06) {
  const t0 = pairs[0][0], t1 = pairs[pairs.length - 1][0]
  const isEnum = !!sig.labels
  let vMin = sig.min ?? Math.min(...pairs.map(([, v]) => v))
  let vMax = sig.max ?? Math.max(...pairs.map(([, v]) => v))
  if (isEnum) { vMin = 0; vMax = Math.max(...pairs.map(([, v]) => v), 1) }
  if (vMax === vMin) vMax = vMin + 1

  const pad = (vMax - vMin) * padFrac
  const lo  = vMin - pad, hi = vMax + pad

  const tx = t => t1 === t0 ? W / 2 : ((t - t0) / (t1 - t0)) * W
  const ty = v => H - Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * H
  return { tx, ty, vMin, vMax }
}

function _niceTicks(min, max, count) {
  const range = max - min
  const step  = _niceStep(range / (count - 1))
  const start = Math.ceil(min / step) * step
  const ticks = []
  for (let v = start; v <= max + step * 0.01; v += step) ticks.push(parseFloat(v.toFixed(10)))
  return ticks.slice(0, count + 2)
}

function _niceStep(rough) {
  const exp  = Math.pow(10, Math.floor(Math.log10(rough)))
  const frac = rough / exp
  const nice = frac < 1.5 ? 1 : frac < 3 ? 2 : frac < 7 ? 5 : 10
  return nice * exp
}

function _timeTicks(t0, t1, count) {
  const step = (t1 - t0) / (count - 1)
  return Array.from({ length: count }, (_, i) => t0 + i * step)
}

// ── Misc helpers ──────────────────────────────────────────────────────────────
function _color(sig, val) {
  if (sig.critLo !== undefined && val <= sig.critLo) return '#f85149'
  if (sig.warnLo !== undefined && val <= sig.warnLo) return '#e3b341'
  if (sig.crit   !== undefined && val >= sig.crit)   return '#f85149'
  if (sig.warn   !== undefined && val >= sig.warn)   return '#e3b341'
  return 'var(--accent)'
}

function _fmt(val) {
  if (val == null) return '—'
  if (typeof val !== 'number') return String(val)
  return Number.isInteger(val) ? String(val) : val.toFixed(1)
}

function _fmtTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function _fmtTimeFull(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function _fmtRange(rows) {
  const fmt = d => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return `${fmt(rows[0].time)} → ${fmt(rows[rows.length - 1].time)}`
}

function _exportCsv() {
  if (!_rows.length) return
  const equip = getSelectedEquip() ?? 'vehicle'
  const cols  = ['time', ...ALL_SIGS.map(s => s.col ?? s.key)]
  const header = ['time', ...ALL_SIGS.map(s => s.name)].join(',')
  const body = _rows.map(r =>
    cols.map(c => r[c] ?? '').join(',')
  ).join('\n')
  const t0 = new Date(_rows[0].time).toISOString().slice(0,16).replace(/[T:]/g,'-')
  const t1 = new Date(_rows[_rows.length-1].time).toISOString().slice(0,16).replace(/[T:]/g,'-')
  _dlFile(`${equip}_can_${t0}_${t1}.csv`, header + '\n' + body, 'text/csv')
}

function _dlFile(name, content, mime) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type: mime }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

function _setHistStatus(msg, type) {
  const el = document.getElementById('can-hist-status')
  el.textContent = msg
  el.className = `can-hist-st can-hist-st--${type}`
}
