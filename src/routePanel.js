import {
  startRecording, stopRecording, cancelRecording,
  isRecording, getRecordingEquip, getRecordingCount,
  loadRoutes, deleteRoute, renameRoute, setRouteVisible,
  setOnPointCallback
} from './routes.js'
import { getSelectedEquip } from './ui.js'

let _collapsed = false

export function initRoutePanel() {
  _buildPanel()
  setOnPointCallback(count => _updateRecordingStatus(count))
  _renderRouteList()
}

function _buildPanel() {
  const panel = document.createElement('div')
  panel.id = 'route-panel'
  panel.innerHTML = `
    <div id="route-panel-header">
      <span>Routes</span>
      <button id="route-panel-toggle" aria-label="Toggle routes panel">▼</button>
    </div>
    <div id="route-panel-body">
      <button id="record-btn">&#9654; Record Route</button>
      <div id="recording-status">
        <span class="rec-dot"></span>
        <span id="rec-equip"></span>
        <span id="rec-count">0 pts</span>
      </div>
      <div id="name-prompt">
        <input id="name-input" type="text" placeholder="Route name…" maxlength="60" />
        <button id="name-prompt-confirm">Save</button>
        <button id="name-prompt-cancel">Cancel</button>
      </div>
      <div id="route-list"></div>
    </div>
  `
  document.body.appendChild(panel)

  panel.querySelector('#route-panel-header').addEventListener('click', _toggleCollapse)
  panel.querySelector('#record-btn').addEventListener('click', _onRecordClick)
  panel.querySelector('#name-prompt-confirm').addEventListener('click', _onSaveRoute)
  panel.querySelector('#name-prompt-cancel').addEventListener('click', _onCancelSave)

  panel.querySelector('#name-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') _onSaveRoute()
    if (e.key === 'Escape') _onCancelSave()
  })
}

function _toggleCollapse() {
  _collapsed = !_collapsed
  const body = document.getElementById('route-panel-body')
  const btn  = document.getElementById('route-panel-toggle')
  body.classList.toggle('collapsed', _collapsed)
  btn.textContent = _collapsed ? '▶' : '▼'
}

function _onRecordClick() {
  if (isRecording()) {
    // Show name prompt
    document.getElementById('name-prompt').classList.add('visible')
    document.getElementById('name-input').focus()
    return
  }

  const equip = getSelectedEquip()
  if (!equip) {
    _showRecordingStatus('Select a vehicle first', false)
    return
  }

  startRecording(equip)
  const btn = document.getElementById('record-btn')
  btn.textContent = '■ Stop & Save'
  btn.classList.add('recording')
  document.getElementById('rec-equip').textContent = equip
  document.getElementById('rec-count').textContent = '0 pts'
  document.getElementById('recording-status').classList.add('active')
}

function _onSaveRoute() {
  const name = document.getElementById('name-input').value
  const entry = stopRecording(name)

  document.getElementById('name-prompt').classList.remove('visible')
  document.getElementById('name-input').value = ''
  document.getElementById('recording-status').classList.remove('active')
  const btn = document.getElementById('record-btn')
  btn.textContent = '▶ Record Route'
  btn.classList.remove('recording')

  if (!entry) {
    _showRecordingStatus('Not enough points recorded', false)
    return
  }

  _renderRouteList()
}

function _onCancelSave() {
  cancelRecording()
  document.getElementById('name-prompt').classList.remove('visible')
  document.getElementById('name-input').value = ''
  document.getElementById('recording-status').classList.remove('active')
  const btn = document.getElementById('record-btn')
  btn.textContent = '▶ Record Route'
  btn.classList.remove('recording')
}

function _updateRecordingStatus(count) {
  const el = document.getElementById('rec-count')
  if (el) el.textContent = count + ' pts'
}

function _showRecordingStatus(msg, animate) {
  const status = document.getElementById('recording-status')
  const dot = status.querySelector('.rec-dot')
  document.getElementById('rec-equip').textContent = msg
  document.getElementById('rec-count').textContent = ''
  dot.style.visibility = animate ? '' : 'hidden'
  status.classList.add('active')
  setTimeout(() => {
    status.classList.remove('active')
    dot.style.visibility = ''
  }, 3000)
}

function _renderRouteList() {
  const list = document.getElementById('route-list')
  list.innerHTML = ''
  const routes = loadRoutes()
  if (routes.length === 0) {
    list.innerHTML = '<div class="route-empty">No routes saved yet</div>'
    return
  }
  routes.forEach(entry => list.appendChild(_buildRow(entry)))
}

function _buildRow(entry) {
  const row = document.createElement('div')
  row.className = 'route-row'
  row.dataset.id = entry.id

  const vis = document.createElement('input')
  vis.type = 'checkbox'
  vis.className = 'route-vis-toggle'
  vis.checked = entry.visible
  vis.title = 'Show/hide route'
  vis.addEventListener('change', () => setRouteVisible(entry.id, vis.checked))

  const dot = document.createElement('span')
  dot.className = 'route-color-dot'
  dot.style.background = entry.color

  const nameSpan = document.createElement('span')
  nameSpan.className = 'route-name-span'
  nameSpan.textContent = entry.name
  nameSpan.title = 'Click to rename'
  nameSpan.addEventListener('click', () => _startInlineEdit(nameSpan, entry.id, entry.name))

  const del = document.createElement('button')
  del.className = 'route-delete'
  del.textContent = '×'
  del.title = 'Delete route'
  del.addEventListener('click', () => {
    if (window.confirm(`Delete route "${entry.name}"?`)) {
      deleteRoute(entry.id)
      _renderRouteList()
    }
  })

  row.appendChild(vis)
  row.appendChild(dot)
  row.appendChild(nameSpan)
  row.appendChild(del)
  return row
}

function _startInlineEdit(span, id, currentName) {
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'route-name-input'
  input.value = currentName
  input.maxLength = 60

  const commit = () => {
    const newName = input.value.trim() || currentName
    renameRoute(id, newName)
    span.textContent = newName
    input.replaceWith(span)
  }

  input.addEventListener('blur', commit)
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit() }
    if (e.key === 'Escape') { input.replaceWith(span) }
  })

  span.replaceWith(input)
  input.focus()
  input.select()
}
