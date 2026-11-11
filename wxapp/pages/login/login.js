const { authApi } = require('../../utils/api')
const { getServerLabel } = require('../../config/index')
const { saveSession } = require('../../utils/auth')

Page({
  data: {
    mode: 'login',
    loading: false,
    statusBarHeight: 20,
    serverLabel: '',
    form: {
      username: '',
      password: '',
      nickname: ''
    }
  },

  onLoad() {
    let statusBarHeight = 20
    try {
      statusBarHeight = wx.getWindowInfo().statusBarHeight || 20
    } catch (e) {
      statusBarHeight = 20
    }
    this.setData({ statusBarHeight, serverLabel: getServerLabel() })

    // 已登录用户落在登录页时自动回概览
    if (wx.getStorageSync('token')) {
      wx.reLaunch({ url: '/pages/dashboard/dashboard' })
      return
    }
  },

  onShow() {
    this.setData({ serverLabel: getServerLabel() })
  },

  switchMode(e) {
    this.setData({ mode: e.currentTarget.dataset.mode })
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  async submit() {
    if (this.data.loading) return
    const { username, password, nickname } = this.data.form
    if (!username || !password) {
      return wx.showToast({ title: '请输入用户名和密码', icon: 'none' })
    }

    this.setData({ loading: true })
    try {
      if (this.data.mode === 'login') {
        const data = await authApi.login({ username, password })
        saveSession(data)
        wx.reLaunch({ url: '/pages/dashboard/dashboard' })
      } else {
        await authApi.register({ username, password, nickname })
        wx.showToast({ title: '注册成功，请登录', icon: 'none' })
        this.setData({ mode: 'login' })
      }
    } catch (e) {
      // request 层已统一提示
    } finally {
      this.setData({ loading: false })
    }
  },

  goServer() {
    wx.navigateTo({ url: '/pages/profile/server' })
  }
})
