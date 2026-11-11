const { staticUrl, userApi, authApi } = require('../../utils/api')
const { getUser, clearSession, hasPerm, refreshProfile } = require('../../utils/auth')
const { getServerLabel } = require('../../config/index')
const { confirm, toast, toastOk } = require('../../utils/nav')
const { fmtTime } = require('../../utils/format')

Page({
  data: {
    user: {},
    avatarUrl: '',
    avatarChar: '用',
    serverLabel: '',
    lastLogin: '',
    canAnnouncement: true,
    uploading: false
  },

  onShow() {
    this.syncUser(getUser())
    this.setData({ serverLabel: getServerLabel() })
    refreshProfile()
      .then((profile) => this.syncUser(profile || getUser()))
      .catch(() => {})
  },

  syncUser(user) {
    const u = user || {}
    this.setData({
      user: u,
      avatarUrl: staticUrl(u.avatar_url || ''),
      avatarChar: String(u.nickname || u.username || '用').slice(0, 1).toUpperCase(),
      lastLogin: fmtTime(u.last_login),
      canAnnouncement: hasPerm('announcement:view')
    })
  },

  changeAvatar() {
    if (this.data.uploading) return
    const onPick = (filePath) => {
      if (filePath) this.uploadAvatar(filePath)
    }
    if (typeof wx.chooseMedia === 'function') {
      wx.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sizeType: ['compressed'],
        success: (res) => {
          const file = (res.tempFiles || [])[0]
          onPick(file && file.tempFilePath)
        }
      })
      return
    }
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      success: (res) => {
        const files = res.tempFilePaths || []
        onPick(files[0])
      }
    })
  },

  uploadAvatar(filePath) {
    this.setData({ uploading: true })
    wx.showLoading({ title: '上传中…', mask: true })
    userApi
      .uploadAvatar(filePath)
      .then(() => refreshProfile())
      .then(() => {
        wx.hideLoading()
        toastOk('头像已更新')
        this.syncUser(getUser())
      })
      .catch(() => {
        wx.hideLoading()
      })
      .finally(() => {
        this.setData({ uploading: false })
      })
  },

  goServer() {
    wx.navigateTo({ url: '/pages/profile/server' })
  },

  goPassword() {
    wx.navigateTo({ url: '/pages/profile/password' })
  },

  goAnnouncements() {
    wx.navigateTo({ url: '/pages/announcements/announcements' })
  },

  async logout() {
    const ok = await confirm({
      title: '退出登录',
      content: '确认退出当前账号？',
      confirmText: '退出',
      danger: true
    })
    if (!ok) return
    try {
      await authApi.logout()
    } catch (e) {
      // token 无状态，失败也继续清理本地
    }
    clearSession()
    wx.reLaunch({ url: '/pages/login/login' })
  }
})
