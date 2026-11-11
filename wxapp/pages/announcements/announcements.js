const { announcementApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { go, confirm, toastOk } = require('../../utils/nav')
const { ALERT_LEVEL, ALERT_LEVEL_TONE, text, fmtTime } = require('../../utils/format')

const PAGE_SIZE = 20

Page({
  data: {
    list: [],
    total: 0,
    unread: 0,
    page: 1,
    hasMore: true,
    loading: false,
    noPerm: false,
    canView: false
  },

  onShow() {
    const canView = hasPerm('announcement:view')
    this.setData({ canView, noPerm: !canView })
    if (!canView) return
    this.reload()
  },

  onPullDownRefresh() {
    this.reload().then(() => wx.stopPullDownRefresh()).catch(() => wx.stopPullDownRefresh())
  },

  onReachBottom() {
    if (!this.data.hasMore || this.data.loading) return
    this.setData({ page: this.data.page + 1 })
    this.load(true)
  },

  load(append) {
    if (this.data.loading) return Promise.resolve()
    this.setData({ loading: true })
    return announcementApi
      .list({ page: this.data.page, pageSize: PAGE_SIZE })
      .then((data) => {
        const rows = ((data && data.list) || []).map((n, i) => ({
          id: n.id,
          title: n.title,
          content: n.content || '',
          publisher: n.publisher || '',
          level: n.level,
          levelText: text(ALERT_LEVEL, n.level),
          levelTone: ALERT_LEVEL_TONE[n.level] || 'muted',
          read: n.read,
          unread: !n.read,
          time: fmtTime(n.created_at),
          created_at: n.created_at,
          animDelay: (i % 10) * 40
        }))
        const list = append ? this.data.list.concat(rows) : rows
        const total = (data && data.total) || 0
        this.setData({
          list,
          total,
          unread: (data && data.unread) || 0,
          hasMore: list.length < total,
          loading: false
        })
      })
      .catch(() => {
        this.setData({ loading: false })
      })
  },

  reload() {
    this.setData({ page: 1 })
    return this.load(false)
  },

  goDetail(e) {
    go(`/pages/announcements/detail?id=${e.currentTarget.dataset.id}`)
  },

  async markAll() {
    const ok = await confirm({
      title: '全部已读',
      content: '确认将所有公告标记为已读？',
      confirmText: '标记'
    })
    if (!ok) return
    try {
      await announcementApi.markRead(0, true)
      toastOk('已全部标记为已读')
      this.reload()
    } catch (e) {
      // request 已提示
    }
  }
})
