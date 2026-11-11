const {
  PRESET_SERVERS,
  getBaseUrl,
  setBaseUrl,
  getServerLabel
} = require('../../config/index')
const { get } = require('../../utils/request')
const { toast } = require('../../utils/nav')

Page({
  data: {
    presets: [],
    current: '',
    selectedUrl: '',
    customUrl: '',
    serverLabel: '',
    testing: false
  },

  onLoad() {
    this.refresh()
  },

  refresh() {
    const current = getBaseUrl()
    const presets = PRESET_SERVERS.map((p) => ({
      label: p.label,
      url: p.url
    }))
    const isPreset = presets.some((p) => p.url === current)
    this.setData({
      current,
      presets,
      selectedUrl: isPreset ? current : '',
      customUrl: isPreset ? '' : current,
      serverLabel: getServerLabel()
    })
  },

  pickPreset(e) {
    this.setData({
      selectedUrl: e.currentTarget.dataset.url,
      customUrl: ''
    })
  },

  onCustomInput(e) {
    this.setData({
      customUrl: e.detail.value,
      selectedUrl: ''
    })
  },

  async apply() {
    if (this.data.testing) return
    let url = String(this.data.customUrl || this.data.selectedUrl || this.data.current || '').trim()
    if (!url) return toast('请填写服务器地址')
    if (!/^https?:\/\//i.test(url)) return toast('地址需以 http:// 或 https:// 开头')

    url = url.replace(/\/+$/, '')
    if (!/\/api$/i.test(url)) url += '/api'

    setBaseUrl(url)
    this.setData({ testing: true })
    wx.showLoading({ title: '测试连接…', mask: true })

    try {
      // 用公开的 /health 测试连通性，避免账号缺少 dashboard:view 时误判
      await get('/health', null, { silent: true, timeout: 5000 })
      const app = getApp()
      if (app && app.globalData) app.globalData.serverOk = true
      wx.hideLoading()
      toast('连接成功')
      this.refresh()
    } catch (e) {
      wx.hideLoading()
      this.refresh()
      wx.showModal({
        title: '已保存，但连接失败',
        content: `${e.message || '无法访问该地址'}\n\n请确认后端已启动、地址与端口正确，并检查小程序合法域名配置。`,
        showCancel: false,
        confirmColor: '#2b6de8'
      })
    } finally {
      this.setData({ testing: false })
    }
  }
})
