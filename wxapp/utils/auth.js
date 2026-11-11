/**
 * 登录态与权限
 * - token/user 存在本地 storage，冷启动复用
 * - 权限按后端返回的 user.permissions 判断（token 本身不含权限）
 */
const { STORAGE_KEYS } = require('../config/index')
const { authApi } = require('./api')

function getToken() {
  return wx.getStorageSync(STORAGE_KEYS.token) || ''
}

function getUser() {
  return wx.getStorageSync(STORAGE_KEYS.user) || null
}

function saveSession(data) {
  if (!data) return
  if (data.token) wx.setStorageSync(STORAGE_KEYS.token, data.token)
  if (data.user) wx.setStorageSync(STORAGE_KEYS.user, data.user)
}

function clearSession() {
  wx.removeStorageSync(STORAGE_KEYS.token)
  wx.removeStorageSync(STORAGE_KEYS.user)
}

function hasPerm(perm) {
  const user = getUser()
  if (!user || !Array.isArray(user.permissions)) return false
  return user.permissions.indexOf(perm) !== -1
}

function hasAny(perms) {
  if (!Array.isArray(perms) || !perms.length) return true
  return perms.some((p) => hasPerm(p))
}

/** 静默刷新用户资料；失败不打断页面 */
function refreshProfile() {
  return authApi
    .me({ silent: true })
    .then((profile) => {
      if (profile) wx.setStorageSync(STORAGE_KEYS.user, profile)
      return profile
    })
}

module.exports = {
  getToken,
  getUser,
  saveSession,
  clearSession,
  hasPerm,
  hasAny,
  refreshProfile
}
