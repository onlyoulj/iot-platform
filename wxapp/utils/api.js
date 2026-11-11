/**
 * API 模块封装：与 mobile/src/utils/api.js 保持相同的端点与字段约定
 */
const { get, post, put, del, upload } = require('./request')
const { getBaseUrl } = require('../config/index')

/** 后端静态资源地址（/uploads/**）：base 含 /api 前缀时剥掉 */
function staticUrl(path) {
  const p = String(path || '')
  if (!p) return ''
  if (/^https?:\/\//i.test(p)) return p
  return getBaseUrl().replace(/\/api$/, '') + p
}

const authApi = {
  login: (data) => post('/auth/login', data, { skipAuthRedirect: true }),
  register: (data) => post('/auth/register', data, { skipAuthRedirect: true }),
  /** silent：启动时静默校验 token 用 */
  me: (options) => get('/auth/me', null, options),
  logout: () => post('/auth/logout'),
  /** 注意：后端字段为 old_password / new_password */
  password: (data) => post('/auth/password', data)
}

const userApi = {
  updatePoints: (id, points) => put(`/users/${id}/points`, { points }),
  uploadAvatar: (filePath, onProgress) => upload('/users/avatar', filePath, {}, onProgress)
}

const dashboardApi = {
  stats: () => get('/dashboard/stats'),
  trend: (days = 7) => get('/dashboard/trend', { days })
}

const deviceApi = {
  list: (params) => get('/devices', params),
  detail: (id) => get(`/devices/${id}`),
  metrics: (id, range = '1h') => get(`/devices/${id}/metrics`, { range }),
  propsHistory: (id, identifier, range = '24h') => get(`/devices/${id}/props-history`, { identifier, range }),
  timeline: (id, params) => get(`/devices/${id}/timeline`, params),
  commands: (id, params) => get(`/devices/${id}/commands`, params),
  /** 下发远程控制指令：{ action, params } */
  command: (id, data) => post(`/devices/${id}/command`, data),
  shadow: (id) => get(`/devices/${id}/shadow`),
  setDesired: (id, data) => put(`/devices/${id}/shadow/desired`, data),
  groups: () => get('/device-groups'),
  products: () => get('/devices/meta/products'),
  /** 生成设备订阅链接（含 token 与 MQTT 连接信息） */
  subscribeLink: (key) => get(`/subscribe/${key}/link`),
  create: (data) => post('/devices', data),
  update: (id, data) => put(`/devices/${id}`, data),
  remove: (ids) => del(`/devices/${ids}`)
}

const firmwareApi = {
  list: (params) => get('/firmware', params),
  detail: (id) => get(`/firmware/${id}`),
  products: () => get('/firmware/meta/products'),
  publish: (id) => post(`/firmware/${id}/publish`),
  deprecate: (id) => post(`/firmware/${id}/deprecate`),
  remove: (ids) => del(`/firmware/${ids}`),
  upload: (filePath, formData, onProgress) => upload('/firmware/upload', filePath, formData, onProgress)
}

const productApi = {
  list: () => get('/products'),
  create: (data) => post('/products', data),
  detail: (id) => get(`/products/${id}`),
  update: (id, data) => put(`/products/${id}`, data),
  remove: (id) => del(`/products/${id}`),
  properties: (id) => get(`/products/${id}/properties`)
}

const otaApi = {
  list: (params) => get('/ota', params),
  detail: (id) => get(`/ota/${id}`),
  jobs: (id) => get(`/ota/${id}/jobs`),
  create: (data) => post('/ota', data),
  push: (id, resetFailed = false) => post(`/ota/${id}/push${resetFailed ? '?reset_failed=1' : ''}`),
  pause: (id) => post(`/ota/${id}/pause`),
  resume: (id) => post(`/ota/${id}/resume`),
  cancel: (id) => post(`/ota/${id}/cancel`),
  remove: (id) => del(`/ota/${id}`)
}

const alertApi = {
  list: (params) => get('/alerts', params),
  stats: () => get('/alerts/stats'),
  handle: (id, data) => post(`/alerts/${id}/handle`, data)
}

const announcementApi = {
  list: (params) => get('/announcements', params),
  unread: () => get('/announcements/unread'),
  detail: (id) => get(`/announcements/${id}`),
  markRead: (id, all = false) => post(`/announcements/${id}/read${all ? '?all=1' : ''}`)
}

module.exports = {
  staticUrl,
  authApi,
  userApi,
  dashboardApi,
  deviceApi,
  firmwareApi,
  productApi,
  otaApi,
  alertApi,
  announcementApi
}
