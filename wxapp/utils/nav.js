/**
 * 导航与统一交互
 * - tabBar 页用 switchTab，其余 navigateTo
 * - switchTab 不能带 query：写 globalData.pendingFilter，由目标页消费
 */
const TAB_PAGES = [
  '/pages/dashboard/dashboard',
  '/pages/devices/devices',
  '/pages/product/product',
  '/pages/alerts/alerts',
  '/pages/profile/profile'
]

function go(url) {
  const raw = String(url || '')
  const index = raw.indexOf('?')
  const path = index === -1 ? raw : raw.slice(0, index)
  const query = index === -1 ? '' : raw.slice(index + 1)

  if (TAB_PAGES.indexOf(path) !== -1) {
    if (query) {
      const app = getApp()
      if (app && app.globalData) app.globalData.pendingFilter = query
    }
    wx.switchTab({ url: path })
    return
  }
  wx.navigateTo({ url: raw })
}

function back(delta = 1) {
  wx.navigateBack({
    delta,
    fail() {
      wx.switchTab({ url: '/pages/dashboard/dashboard' })
    }
  })
}

function toast(title) {
  wx.showToast({ title: String(title || ''), icon: 'none' })
}

function toastOk(title) {
  wx.showToast({ title: String(title || '成功'), icon: 'success' })
}

/**
 * confirm 封装
 * @param {object} opts { title, content, confirmText, danger }
 * @returns {Promise<boolean>}
 */
function confirm(opts = {}) {
  return new Promise((resolve) => {
    wx.showModal({
      title: opts.title || '提示',
      content: opts.content || '',
      confirmText: opts.confirmText || '确定',
      cancelText: opts.cancelText || '取消',
      confirmColor: opts.danger ? '#f0654f' : '#2b6de8',
      success(res) {
        resolve(!!res.confirm)
      },
      fail() {
        resolve(false)
      }
    })
  })
}

function copyText(value, tip) {
  const content = String(value || '')
  if (!content) return
  wx.setClipboardData({
    data: content,
    success() {
      toast(tip || '已复制')
    }
  })
}

/** 读取并清空跨 tab 筛选条件 */
function takePendingFilter() {
  const app = getApp()
  const query = (app && app.globalData && app.globalData.pendingFilter) || ''
  if (app && app.globalData) app.globalData.pendingFilter = ''
  return parseQuery(query)
}

function parseQuery(query) {
  const result = {}
  String(query || '')
    .split('&')
    .forEach((pair) => {
      if (!pair) return
      const idx = pair.indexOf('=')
      const key = idx === -1 ? pair : pair.slice(0, idx)
      const value = idx === -1 ? '' : pair.slice(idx + 1)
      if (!key) return
      try {
        result[decodeURIComponent(key)] = decodeURIComponent(value)
      } catch (e) {
        result[key] = value
      }
    })
  return result
}

module.exports = {
  TAB_PAGES,
  go,
  back,
  toast,
  toastOk,
  confirm,
  copyText,
  takePendingFilter,
  parseQuery
}
