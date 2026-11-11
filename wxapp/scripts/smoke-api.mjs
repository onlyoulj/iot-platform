/**
 * 后端 API 冒烟（Node 18+，零依赖）
 * ------------------------------------------------------------------
 * 用途：在不打开微信开发者工具的情况下，验证 wxapp 依赖的端点与返回结构。
 * 用法：
 *   node scripts/smoke-api.mjs
 *   API_BASE=http://192.168.0.127:3000/api SMOKE_USER=admin SMOKE_PASS=Admin@123 node scripts/smoke-api.mjs
 *
 * 注意：变量名带 SMOKE_ 前缀，避免和系统已有的 USERNAME / PASSWORD 环境变量冲突。
 */

const BASE = (process.env.API_BASE || 'http://127.0.0.1:3000/api').replace(/\/+$/, '')
const USERNAME = process.env.SMOKE_USER || 'admin'
const PASSWORD = process.env.SMOKE_PASS || 'Admin@123'
const VIEWER_USER = process.env.SMOKE_VIEWER_USER || 'viewer'
const VIEWER_PASS = process.env.SMOKE_VIEWER_PASS || 'Viewer@123'

let token = ''

function buildQuery(query) {
  if (!query) return ''
  const parts = []
  Object.keys(query).forEach((key) => {
    const value = query[key]
    if (value === undefined || value === null || value === '') return
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
  })
  return parts.length ? `?${parts.join('&')}` : ''
}

async function call(path, options = {}) {
  const { method = 'GET', query, body, auth = true } = options
  const headers = {}
  if (auth) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(`${BASE}${path}${buildQuery(query)}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  let payload = null
  try {
    payload = await res.json()
  } catch (e) {
    throw new Error(`${method} ${path} 返回非 JSON（HTTP ${res.status}）`)
  }
  if (payload.code !== 0) {
    throw new Error(`${method} ${path} 失败：code=${payload.code} message=${payload.message || ''}`)
  }
  return payload.data
}

function line(label, value) {
  console.log(`  ${label}: ${value}`)
}

async function login() {
  const data = await call('/auth/login', {
    method: 'POST',
    auth: false,
    body: { username: USERNAME, password: PASSWORD }
  })
  if (!data || !data.token) throw new Error('登录响应缺少 token')
  if (!data.user || !Array.isArray(data.user.permissions)) {
    throw new Error('登录响应缺少 user.permissions')
  }
  token = data.token
  console.log(`\n[登录] ${USERNAME} → ${data.user.nickname || data.user.username}（${data.user.group_name || '-'}，${data.user.permissions.length} 权限点）`)
}

async function checkDashboard() {
  console.log('\n[概览]')
  const stats = await call('/dashboard/stats')
  line('stats', JSON.stringify(stats))
  for (const key of ['deviceCount', 'onlineCount', 'firmwareCount', 'todayAlerts']) {
    if (typeof stats[key] !== 'number') throw new Error(`dashboard/stats 缺少数字字段 ${key}`)
  }
  const trend = await call('/dashboard/trend', { query: { days: 7 } })
  line('trend', `${Array.isArray(trend) ? trend.length : '非数组'} 天`)
}

async function checkDevices() {
  console.log('\n[设备]')
  const data = await call('/devices', { query: { page: 1, pageSize: 5 } })
  const rows = data.list || []
  line('list', `total=${data.total} 返回=${rows.length}`)
  if (!rows.length) {
    console.log('  （种子库无设备，跳过详情类接口）')
    return
  }
  const d = rows[0]
  line('首条字段', Object.keys(d).slice(0, 14).join(', '))
  for (const key of ['id', 'device_name', 'status']) {
    if (d[key] === undefined) throw new Error(`设备列表缺少字段 ${key}`)
  }

  const detail = await call(`/devices/${d.id}`)
  line('detail', `${detail.name || detail.device_name}，status=${detail.status}，props=${(detail.props || []).length}`)

  const metrics = await call(`/devices/${d.id}/metrics`, { query: { range: '1h' } })
  line('metrics', `points=${(metrics.points || []).length} source=${metrics.source || '-'}`)

  const commands = await call(`/devices/${d.id}/commands`, { query: { limit: 5 } })
  line('commands', `${Array.isArray(commands) ? commands.length : (commands.list || []).length} 条（${Array.isArray(commands) ? '裸数组' : '对象'}）`)

  const shadow = await call(`/devices/${d.id}/shadow`)
  line('shadow', `desired=${Object.keys(shadow.desired || {}).length} reported=${Object.keys(shadow.reported || {}).length}`)

  const timeline = await call(`/devices/${d.id}/timeline`, { query: { limit: 20 } })
  line('timeline', `${Array.isArray(timeline) ? timeline.length : 0} 条`)

  const groups = await call('/device-groups')
  line('device-groups', `根节点 ${Array.isArray(groups) ? groups.length : 0} 个`)

  const products = await call('/devices/meta/products')
  line('meta/products', `${Array.isArray(products) ? products.length : 0} 个`)
}

async function checkProductsFirmwareOta() {
  console.log('\n[产品 / 固件 / OTA]')
  const products = await call('/products')
  line('products', `${Array.isArray(products) ? products.length : 0} 个`)
  if (Array.isArray(products) && products[0]) {
    const props = await call(`/products/${products[0].id}/properties`)
    line('物模型属性', `${Array.isArray(props) ? props.length : 0} 个`)
  }

  const firmware = await call('/firmware', { query: { page: 1, pageSize: 5 } })
  line('firmware', `total=${firmware.total} 返回=${(firmware.list || []).length}`)

  const fwProducts = await call('/firmware/meta/products')
  line('firmware/meta/products', `${Array.isArray(fwProducts) ? fwProducts.length : 0} 个`)

  const ota = await call('/ota', { query: { page: 1, pageSize: 5 } })
  line('ota', `total=${ota.total} 返回=${(ota.list || []).length}`)
  if (ota.list && ota.list[0]) {
    const taskId = ota.list[0].id
    const detail = await call(`/ota/${taskId}`)
    line('ota detail', `${detail.name}，status=${detail.status}，failDevices=${(detail.failDevices || []).length}`)
    const jobs = await call(`/ota/${taskId}/jobs`)
    line('ota jobs', `jobs=${(jobs.jobs || []).length}`)
  }
}

async function checkAlertsAnnouncements() {
  console.log('\n[告警 / 公告]')
  const alerts = await call('/alerts', { query: { page: 1, pageSize: 5 } })
  line('alerts', `total=${alerts.total} 返回=${(alerts.list || []).length}`)
  const stats = await call('/alerts/stats')
  line('alerts/stats', JSON.stringify(stats))

  const announcements = await call('/announcements', { query: { page: 1, pageSize: 5 } })
  line('announcements', `total=${announcements.total} unread=${announcements.unread} 返回=${(announcements.list || []).length}`)
  const unread = await call('/announcements/unread')
  line('announcements/unread', JSON.stringify(unread))
}

async function checkViewerForbidden() {
  console.log('\n[只读账号 403 语义]')
  const data = await call('/auth/login', {
    method: 'POST',
    auth: false,
    body: { username: VIEWER_USER, password: VIEWER_PASS }
  })
  const viewerToken = data.token
  const res = await fetch(`${BASE}/devices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${viewerToken}`
    },
    body: JSON.stringify({})
  })
  line('viewer POST /devices', `HTTP ${res.status}（期望 403）`)
  if (res.status !== 403) {
    throw new Error(`只读账号创建设备返回 HTTP ${res.status}，期望 403（wxapp 依赖 403 不登出）`)
  }
  const me = await fetch(`${BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  })
  line('viewer GET /auth/me', `HTTP ${me.status}（403 后会话仍有效）`)
  if (me.status !== 200) throw new Error('只读账号在 403 后会话失效，与预期不符')
}

async function main() {
  console.log(`API_BASE = ${BASE}`)
  const health = await fetch(`${BASE}/health`).then((r) => r.json())
  if (health.code !== 0) throw new Error(`/health 失败：${JSON.stringify(health)}`)
  console.log(`[健康检查] code=0 time=${health.time}`)
  await login()
  await checkDashboard()
  await checkDevices()
  await checkProductsFirmwareOta()
  await checkAlertsAnnouncements()
  await checkViewerForbidden()
  console.log('\n✅ API 冒烟通过')
}

main().catch((err) => {
  console.error(`\n❌ API 冒烟失败：${err.message}`)
  process.exit(1)
})
