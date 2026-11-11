const { alertApi, deviceApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { STORAGE_KEYS } = require('../../config/index')
const { copyText, confirm, toast, toastOk } = require('../../utils/nav')
const {
  ALERT_LEVEL,
  ALERT_LEVEL_TONE,
  ALERT_STATUS,
  ALERT_STATUS_TONE,
  text,
  fmtTime
} = require('../../utils/format')

function fmtCn(value) {
  const s = String(value || '')
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/)
  if (!m) return s || '--'
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日 ${m[4]}:${m[5]}`
}

function suggestionOf(content) {
  const c = String(content || '')
  if (/离线|offline|超时|timeout/i.test(c)) {
    return '检查设备供电与网络连接，确认 MQTT Broker 可访问；必要时重启设备或重新订阅，并观察后续心跳是否恢复。'
  }
  if (/电量|电池|battery/i.test(c)) {
    return '请检查设备电池电量，及时充电或更换电池，并确认低电量告警阈值是否合理。'
  }
  if (/信号|signal|rssi/i.test(c)) {
    return '检查天线连接与安装位置，避开金属遮挡与强干扰源，必要时调整网关位置或增加中继设备。'
  }
  return '请检查设备运行状态与最近上报数据，必要时通过远程控制下发「查询状态」或「重启」指令。'
}

function normalize(a) {
  if (!a) return null
  return {
    id: a.id,
    level: a.level,
    levelText: text(ALERT_LEVEL, a.level),
    levelTone: ALERT_LEVEL_TONE[a.level] || 'muted',
    content: a.content || '',
    device_name: a.device_name || '',
    product_name: a.product_name || '',
    status: a.status,
    statusText: text(ALERT_STATUS, a.status),
    statusTone: ALERT_STATUS_TONE[a.status] || 'muted',
    handler: a.handler || '',
    read: a.read,
    created_at: a.created_at,
    time: fmtTime(a.created_at)
  }
}

Page({
  data: {
    id: null,
    alert: null,
    dateCn: '',
    suggestion: '',
    loading: true,
    notFound: false,
    showMenu: false,
    canHandle: false
  },

  onLoad(options) {
    const id = Number(options && options.id)
    this.setData({
      id,
      canHandle: hasPerm('alert:handle')
    })

    if (!hasPerm('alert:view')) {
      this.setData({ loading: false, notFound: true })
      return
    }

    const app = getApp()
    const cached = app && app.globalData ? app.globalData.alertDetail : null
    const raw = wx.getStorageSync(STORAGE_KEYS.alertCache)
    const stored = Array.isArray(raw) ? raw : []

    if (cached && Number(cached.id) === id) {
      this.applyAlert(cached)
      return
    }
    const hit = stored.find((a) => Number(a.id) === id)
    if (hit) {
      this.applyAlert(hit)
      return
    }
    this.fetchFromList(id)
  },

  applyAlert(raw) {
    const alert = normalize(raw)
    this.setData({
      alert,
      dateCn: fmtCn(alert.created_at),
      suggestion: suggestionOf(alert.content),
      loading: false,
      notFound: !alert
    })
  },

  fetchFromList(id) {
    alertApi
      .list({ page: 1, pageSize: 50 })
      .then((data) => {
        const rows = (data && data.list) || []
        const hit = rows.find((a) => Number(a.id) === id)
        if (!hit) {
          this.setData({ loading: false, notFound: true })
          return
        }
        this.applyAlert(hit)
      })
      .catch(() => {
        this.setData({ loading: false, notFound: true })
      })
  },

  toggleMenu() {
    this.setData({ showMenu: !this.data.showMenu })
  },

  copyContent() {
    const content = this.data.alert ? this.data.alert.content : ''
    copyText(content, '告警内容已复制')
    this.setData({ showMenu: false })
  },

  async markHandled() {
    const alert = this.data.alert
    if (!alert) return
    wx.showModal({
      title: '标记处理',
      content: '确认将该告警标记为已处理？',
      confirmColor: '#2b6de8',
      success: async (res) => {
        if (!res.confirm) return
        try {
          await alertApi.handle(alert.id, { action: '确认' })
          const updated = Object.assign({}, alert, {
            status: 'handled',
            statusText: text(ALERT_STATUS, 'handled'),
            statusTone: ALERT_STATUS_TONE.handled,
            handler: '管理员',
            read: 1
          })
          this.setData({ alert: updated, showMenu: false })
          this.updateCache(updated)
          toastOk('已标记处理')
        } catch (e) {
          // request 已提示
        }
      }
    })
  },

  updateCache(updated) {
    try {
      const raw = wx.getStorageSync(STORAGE_KEYS.alertCache)
      const cache = Array.isArray(raw) ? raw : []
      const next = cache.map((a) => (Number(a.id) === Number(updated.id) ? Object.assign({}, a, {
        status: updated.status,
        statusText: updated.statusText,
        statusTone: updated.statusTone,
        handler: updated.handler,
        read: updated.read
      }) : a))
      wx.setStorageSync(STORAGE_KEYS.alertCache, next)
    } catch (e) {}
    const app = getApp()
    if (app && app.globalData && app.globalData.alertDetail && Number(app.globalData.alertDetail.id) === Number(updated.id)) {
      app.globalData.alertDetail = Object.assign({}, app.globalData.alertDetail, {
        status: updated.status,
        statusText: updated.statusText,
        statusTone: updated.statusTone,
        handler: updated.handler,
        read: updated.read
      })
    }
  },

  viewDevice(e) {
    const alert = this.data.alert
    const name = (e && e.currentTarget && e.currentTarget.dataset.device) || (alert && alert.device_name)
    if (!name) return toast('该告警未关联设备')
    this.setData({ showMenu: false })
    deviceApi
      .list({ search: name, pageSize: 1 })
      .then((data) => {
        const hit = data && data.list && data.list[0]
        if (!hit) return toast('未找到关联设备')
        wx.navigateTo({ url: `/pages/devices/detail?id=${hit.id}` })
      })
      .catch(() => {})
  },

  goBack() {
    wx.navigateBack({
      fail() {
        wx.switchTab({ url: '/pages/alerts/alerts' })
      }
    })
  }
})
