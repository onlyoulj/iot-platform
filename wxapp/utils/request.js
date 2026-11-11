/**
 * 统一请求封装（wx.request）
 * ------------------------------------------------------------------
 * - baseURL 动态读取 config/index.js（支持运行时切换后端）
 * - 统一携带 Authorization: Bearer <token>
 * - 统一解析 { code, message, data } 协议，code=0 视为成功
 * - 401 清会话并回登录；403 只提示无权限，不登出
 */
const { getBaseUrl, STORAGE_KEYS } = require('../config/index')

function getToken() {
  return wx.getStorageSync(STORAGE_KEYS.token) || ''
}

function clearSession() {
  wx.removeStorageSync(STORAGE_KEYS.token)
  wx.removeStorageSync(STORAGE_KEYS.user)
}

let redirecting = false

function redirectToLogin() {
  clearSession()
  if (redirecting) return
  redirecting = true
  wx.reLaunch({
    url: '/pages/login/login',
    complete() {
      setTimeout(() => { redirecting = false }, 500)
    }
  })
}

function buildQuery(params) {
  if (!params) return ''
  const parts = []
  Object.keys(params).forEach((key) => {
    const value = params[key]
    if (value === undefined || value === null || value === '') return
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
  })
  return parts.length ? `?${parts.join('&')}` : ''
}

function toast(title, icon) {
  wx.showToast({ title: String(title || ''), icon: icon || 'none' })
}

function makeError(message, extra) {
  return Object.assign(new Error(message), extra || {})
}

/**
 * @param {string} url 以 / 开头的 API 路径，如 /devices
 * @param {object} options { method, params, data, timeout, silent }
 * @returns {Promise<any>} 后端 data 字段
 */
function request(url, options = {}) {
  const {
    method = 'GET',
    params,
    data,
    timeout = 15000,
    silent = false,
    // 登录/注册失败会返回 code=401，此时不应再 reLaunch 登录页
    skipAuthRedirect = false
  } = options
  const fullUrl = `${getBaseUrl()}${url}${buildQuery(params)}`
  const token = getToken()

  return new Promise((resolve, reject) => {
    wx.request({
      url: fullUrl,
      method,
      data,
      timeout,
      header: {
        'Content-Type': 'application/json',
        Authorization: token ? `Bearer ${token}` : ''
      },
      success(res) {
        const body = res.data && typeof res.data === 'object' ? res.data : {}

        // 登录失效：只有 401 才清会话
        if (res.statusCode === 401 || body.code === 401) {
          if (!silent) toast(body.message || '登录已过期，请重新登录')
          if (!skipAuthRedirect) redirectToLogin()
          return reject(makeError(body.message || 'unauthorized', { statusCode: 401 }))
        }

        // 已登录但无权限：提示后保留会话（修复移动端 403 误登出）
        if (res.statusCode === 403 || body.code === 403) {
          const msg = body.message || '无权限执行此操作'
          if (!silent) toast(msg)
          return reject(makeError(msg, { statusCode: 403, forbidden: true }))
        }

        if (res.statusCode >= 200 && res.statusCode < 300 && body.code === 0) {
          return resolve(body.data)
        }

        const msg = body.message || `请求失败(${res.statusCode})`
        if (!silent) toast(msg)
        return reject(makeError(msg, { statusCode: res.statusCode, code: body.code }))
      },
      fail(err) {
        const msg = '网络异常，请检查服务器设置'
        if (!silent) toast(msg)
        reject(makeError(msg, { network: true, errMsg: err && err.errMsg }))
      }
    })
  })
}

/**
 * 文件上传（头像 / 固件）
 * @param {string} url API 路径
 * @param {string} filePath 临时文件路径
 * @param {object} formData 附加表单字段
 * @param {(percent:number)=>void} onProgress 上传进度回调
 */
function upload(url, filePath, formData, onProgress) {
  const token = getToken()
  return new Promise((resolve, reject) => {
    const task = wx.uploadFile({
      url: `${getBaseUrl()}${url}`,
      filePath,
      name: 'file',
      formData: formData || {},
      header: {
        Authorization: token ? `Bearer ${token}` : ''
      },
      success(res) {
        let body = {}
        try {
          body = JSON.parse(res.data || '{}')
        } catch (e) {
          body = {}
        }
        if (res.statusCode === 401 || body.code === 401) {
          toast(body.message || '登录已过期，请重新登录')
          redirectToLogin()
          return reject(makeError(body.message || 'unauthorized', { statusCode: 401 }))
        }
        if (res.statusCode === 403 || body.code === 403) {
          const msg = body.message || '无权限执行此操作'
          toast(msg)
          return reject(makeError(msg, { statusCode: 403, forbidden: true }))
        }
        if (res.statusCode >= 200 && res.statusCode < 300 && body.code === 0) {
          return resolve(body.data)
        }
        const msg = body.message || `上传失败(${res.statusCode})`
        toast(msg)
        reject(makeError(msg, { statusCode: res.statusCode, code: body.code }))
      },
      fail(err) {
        const msg = '上传网络异常'
        toast(msg)
        reject(makeError(msg, { network: true, errMsg: err && err.errMsg }))
      }
    })
    if (task && typeof task.onProgressUpdate === 'function' && typeof onProgress === 'function') {
      task.onProgressUpdate((e) => onProgress(e.progress))
    }
  })
}

const get = (url, params, options = {}) => request(url, Object.assign({}, options, { params }))
const post = (url, data, options = {}) => request(url, Object.assign({}, options, { method: 'POST', data }))
const put = (url, data, options = {}) => request(url, Object.assign({}, options, { method: 'PUT', data }))
const del = (url, data, options = {}) => request(url, Object.assign({}, options, { method: 'DELETE', data }))

module.exports = {
  request,
  upload,
  get,
  post,
  put,
  del,
  getToken,
  clearSession
}
