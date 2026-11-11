const { dashboardApi, announcementApi, staticUrl } = require('../../utils/api')
const { getUser, hasPerm } = require('../../utils/auth')
const { countUp, stopCountUp } = require('../../utils/motion')
const { go } = require('../../utils/nav')

const ALL_QUICK = [
  { key: 'devices', icon: '📱', label: '设备', path: '/pages/devices/devices', perm: 'device:view' },
  { key: 'alerts', icon: '🔔', label: '告警', path: '/pages/alerts/alerts', perm: 'alert:view' },
  { key: 'firmware', icon: '📦', label: '固件', path: '/pages/firmware/firmware', perm: 'firmware:view' },
  { key: 'ota', icon: '🚀', label: 'OTA', path: '/pages/ota/ota', perm: 'ota:view' },
  { key: 'announcement', icon: '📢', label: '公告', path: '/pages/announcements/announcements', perm: 'announcement:view' },
  { key: 'server', icon: '🖥️', label: '服务器', path: '/pages/profile/server', perm: '' },
  { key: 'password', icon: '🔑', label: '改密码', path: '/pages/profile/password', perm: '' },
  { key: 'profile', icon: '👤', label: '我的', path: '/pages/profile/profile', perm: '' }
]

Page({
  data: {
    user: {},
    avatarUrl: '',
    avatarChar: '用',
    deviceCount: null,
    onlineCount: null,
    firmwareCount: null,
    todayAlerts: null,
    trend: [],
    trendBars: [],
    days: 7,
    bubble: '',
    annUnread: 0,
    marqueeList: [],
    serverOk: false,
    loading: true,
    noPerm: false,
    canDevice: false,
    canFirmware: false,
    canAlert: false,
    canAnnouncement: false,
    quickList: []
  },

  onShow() {
    this.syncUser()
    this.syncPerms()
    this.load()
  },

  onUnload() {
    stopCountUp(this)
    if (this._bubbleTimer) clearTimeout(this._bubbleTimer)
  },

  onPullDownRefresh() {
    const done = () => wx.stopPullDownRefresh()
    this.load().then(done).catch(done)
  },

  syncUser() {
    const user = getUser() || {}
    this.setData({
      user,
      avatarUrl: staticUrl(user.avatar_url || ''),
      avatarChar: String(user.nickname || user.username || '用').slice(0, 1).toUpperCase()
    })
  },

  syncPerms() {
    const canDevice = hasPerm('device:view')
    const canFirmware = hasPerm('firmware:view')
    const canAlert = hasPerm('alert:view')
    const canAnnouncement = hasPerm('announcement:view')
    const canDashboard = hasPerm('dashboard:view')

    const quickList = ALL_QUICK.filter((q) => !q.perm || hasPerm(q.perm))
    this.setData({
      canDevice,
      canFirmware,
      canAlert,
      canAnnouncement,
      noPerm: !canDashboard,
      quickList
    })
  },

  async load() {
    if (this.data.noPerm) {
      this.setData({ loading: false })
      return
    }
    this.setData({ loading: true })
    try {
      const [stats, trendData] = await Promise.all([
        dashboardApi.stats(),
        dashboardApi.trend(this.data.days)
      ])
      countUp(this, ['deviceCount', 'onlineCount', 'firmwareCount', 'todayAlerts'], stats)
      this.buildTrend(trendData || [])
      this.setData({ serverOk: true, loading: false })
    } catch (e) {
      this.setData({ serverOk: false, loading: false })
    }
    await this.loadAnnouncements()
  },

  buildTrend(trend) {
    const maxOnline = Math.max(1, ...trend.map((t) => Number(t.online) || 0))
    const bars = trend.map((item, i) => ({
      key: i,
      label: trend.length <= 10 || i % 5 === 0 || i === trend.length - 1 ? item.date : '',
      height: `${Math.max(6, Math.round(((Number(item.online) || 0) / maxOnline) * 160))}rpx`,
      delay: Math.min(i, 14) * 26,
      value: Number(item.online) || 0
    }))
    this.setData({ trend, trendBars: bars })
  },

  async loadAnnouncements() {
    if (!this.data.canAnnouncement) {
      this.setData({ annUnread: 0, marqueeList: [] })
      return
    }
    try {
      const [unread, listData] = await Promise.all([
        announcementApi.unread(),
        announcementApi.list({ status: 'unread', page: 1, pageSize: 5 })
      ])
      const notices = (listData && listData.list) || []
      let marqueeList = notices.map((n, i) => ({ key: `n${i}`, title: n.title }))
      if (marqueeList.length === 1) {
        marqueeList = [0, 1, 2, 3].map((i) => ({ key: `r${i}`, title: notices[0].title }))
      } else if (marqueeList.length > 1) {
        marqueeList = marqueeList.concat(marqueeList.map((n, i) => ({ key: `dup${i}`, title: n.title })))
      }
      this.setData({
        annUnread: (unread && unread.unread) || 0,
        marqueeList
      })
    } catch (e) {
      this.setData({ annUnread: 0, marqueeList: [] })
    }
  },

  switchDays(e) {
    const days = Number(e.currentTarget.dataset.days)
    if (days === this.data.days) return
    this.setData({ days, bubble: '' })
    dashboardApi
      .trend(days)
      .then((data) => this.buildTrend(data || []))
      .catch(() => {})
  },

  onTrendTap(e) {
    const index = e.detail.index
    const item = this.data.trend[index]
    if (!item) return
    this.setData({ bubble: `${item.date}  在线 ${item.online}` })
    if (this._bubbleTimer) clearTimeout(this._bubbleTimer)
    this._bubbleTimer = setTimeout(() => this.setData({ bubble: '' }), 2200)
  },

  onQuickTap(e) {
    go(e.currentTarget.dataset.path)
  },

  goDevices() {
    go('/pages/devices/devices')
  },

  goOnline() {
    go('/pages/devices/devices?status=online')
  },

  goFirmware() {
    go('/pages/firmware/firmware')
  },

  goAlerts() {
    go('/pages/alerts/alerts')
  },

  goAnnouncements() {
    go('/pages/announcements/announcements')
  }
})
