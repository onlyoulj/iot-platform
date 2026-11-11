const { alertApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { go } = require('../../utils/nav')
const { STORAGE_KEYS } = require('../../config/index')
const { countUp, stopCountUp } = require('../../utils/motion')
const {
  ALERT_LEVEL,
  ALERT_LEVEL_TONE,
  ALERT_STATUS,
  ALERT_STATUS_TONE,
  text,
  fmtTime
} = require('../../utils/format')

const PAGE_SIZE = 20
const CACHE_LIMIT = 50

Page({
  data: {
    statusTabs: [
      { label: '全部', value: '' },
      { label: '未处理', value: 'unhandled' },
      { label: '已处理', value: 'handled' }
    ],
    status: '',
    list: [],
    page: 1,
    total: 0,
    hasMore: true,
    loading: false,
    noPerm: false,
    canHandle: false,

    statsUnhandled: null,
    statsCritical: null,
    statsHandled: null,
    statsTotal: null
  },

  onShow() {
    const canView = hasPerm('alert:view')
    this.setData({
      noPerm: !canView,
      canHandle: hasPerm('alert:handle')
    })
    if (!canView) return
    this.reload()
    this.loadStats()
  },

  onUnload() {
    stopCountUp(this)
  },

  onPullDownRefresh() {
    Promise.all([this.reload(), this.loadStats()])
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh())
  },

  onReachBottom() {
    if (!this.data.hasMore || this.data.loading) return
    this.setData({ page: this.data.page + 1 })
    this.load(true)
  },

  load(append) {
    if (this.data.loading) return Promise.resolve()
    this.setData({ loading: true })
    return alertApi
      .list({
        status: this.data.status,
        page: this.data.page,
        pageSize: PAGE_SIZE
      })
      .then((data) => {
        const rows = ((data && data.list) || []).map((a, i) => ({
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
          time: fmtTime(a.created_at),
          animDelay: (i % 10) * 40
        }))
        const list = append ? this.data.list.concat(rows) : rows
        const total = (data && data.total) || 0
        this.setData({
          list,
          total,
          hasMore: list.length < total,
          loading: false
        })
        // 告警没有详情接口，缓存列表供详情页读取
        try {
          wx.setStorageSync(STORAGE_KEYS.alertCache, list.slice(0, CACHE_LIMIT))
        } catch (e) {}
      })
      .catch(() => {
        this.setData({ loading: false })
      })
  },

  reload() {
    this.setData({ page: 1 })
    return this.load(false)
  },

  loadStats() {
    return alertApi
      .stats()
      .then((stats) => {
        countUp(this, ['statsTotal', 'statsUnhandled', 'statsCritical', 'statsHandled'], stats)
      })
      .catch(() => {})
  },

  switchStatus(e) {
    const value = e.currentTarget.dataset.value
    if (value === this.data.status) return
    this.setData({ status: value })
    this.reload()
  },

  goDetail(e) {
    const id = Number(e.currentTarget.dataset.id)
    const alert = this.data.list.find((a) => Number(a.id) === id)
    const app = getApp()
    if (app && app.globalData) app.globalData.alertDetail = alert || null
    go(`/pages/alerts/detail?id=${id}`)
  }
})
