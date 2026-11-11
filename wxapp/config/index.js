/**
 * 后端服务器配置
 * ------------------------------------------------------------------
 * - 每次请求动态读取 storage，支持运行时切换
 * - develop/trial 默认指向局域网开发机；release 默认生产 HTTPS 占位
 * - 正式版必须在微信公众平台配置 request 合法域名（见 README）
 */
const STORAGE_KEYS = {
  baseUrl: 'iot_server_base_url',
  token: 'token',
  user: 'user',
  alertCache: 'alert_list_cache'
}

const LOCAL_DEFAULT = 'http://127.0.0.1:3000/api'
const LAN_DEFAULT = 'http://192.168.0.127:3000/api'
const PROD_DEFAULT = 'https://iot.example.com/api'

function envVersion() {
  try {
    return (wx.getAccountInfoSync().miniProgram.envVersion || 'develop')
  } catch (e) {
    return 'develop'
  }
}

const IS_RELEASE = envVersion() === 'release'
// 开发者工具与电脑同机，默认走本机后端；真机预览在「服务器设置」切换为局域网地址
const DEFAULT_BASE_URL = IS_RELEASE ? PROD_DEFAULT : LOCAL_DEFAULT

const PRESET_SERVERS = [
  { label: '本机开发', url: LOCAL_DEFAULT },
  { label: '局域网（NAS）', url: LAN_DEFAULT },
  { label: '生产环境', url: PROD_DEFAULT }
]

function getDefaultBaseUrl() {
  return DEFAULT_BASE_URL
}

function getBaseUrl() {
  return wx.getStorageSync(STORAGE_KEYS.baseUrl) || DEFAULT_BASE_URL
}

function setBaseUrl(url) {
  const trimmed = String(url || '').trim().replace(/\/+$/, '')
  if (trimmed) {
    wx.setStorageSync(STORAGE_KEYS.baseUrl, trimmed)
  } else {
    wx.removeStorageSync(STORAGE_KEYS.baseUrl)
  }
  return trimmed
}

function getToken() {
  return wx.getStorageSync(STORAGE_KEYS.token) || ''
}

function getServerLabel() {
  const url = getBaseUrl()
  const hit = PRESET_SERVERS.find((s) => s.url === url)
  return hit ? hit.label : url
}

module.exports = {
  STORAGE_KEYS,
  IS_RELEASE,
  DEFAULT_BASE_URL,
  PRESET_SERVERS,
  getDefaultBaseUrl,
  getBaseUrl,
  setBaseUrl,
  getToken,
  getServerLabel
}
