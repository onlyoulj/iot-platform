const { refreshProfile } = require('./utils/auth')

App({
  globalData: {
    // switchTab 无法携带 query，跨 tab 筛选条件临时放这里
    pendingFilter: '',
    // 告警详情没有独立的 GET 接口，列表页把当前记录放这里
    alertDetail: null,
    serverOk: false
  },

  onLaunch() {
    const token = wx.getStorageSync('token')
    if (!token) {
      wx.reLaunch({ url: '/pages/login/login' })
      return
    }
    // 有凭证直接进入概览，后台静默刷新用户资料（头像/积分/权限可能已变化）
    refreshProfile().catch(() => {})
  },

  onError(err) {
    console.error('[wxapp] uncaught error', err)
  }
})
