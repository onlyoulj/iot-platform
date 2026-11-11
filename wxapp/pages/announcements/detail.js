const { announcementApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { toastOk } = require('../../utils/nav')
const { ALERT_LEVEL, ALERT_LEVEL_TONE, text, fmtTime } = require('../../utils/format')

Page({
  data: {
    id: null,
    item: null,
    loading: true,
    notFound: false
  },

  onLoad(options) {
    const id = Number(options && options.id)
    this.setData({ id })
    if (!hasPerm('announcement:view')) {
      this.setData({ loading: false, notFound: true })
      return
    }
    this.load()
  },

  load() {
    return announcementApi
      .detail(this.data.id)
      .then((n) => {
        this.setData({
          item: {
            id: n.id,
            title: n.title,
            content: n.content || '',
            publisher: n.publisher || '',
            level: n.level,
            levelText: text(ALERT_LEVEL, n.level),
            levelTone: ALERT_LEVEL_TONE[n.level] || 'muted',
            time: fmtTime(n.created_at),
            updatedText: n.updated_at ? fmtTime(n.updated_at) : '',
            read: !!n.read,
            readAt: n.read_at ? fmtTime(n.read_at) : '',
            created_at: n.created_at
          },
          loading: false,
          notFound: false
        })
      })
      .catch(() => {
        this.setData({ loading: false, notFound: true })
      })
  },

  async markRead() {
    try {
      await announcementApi.markRead(this.data.id)
      toastOk('已标记为已读')
      this.setData({
        'item.read': true,
        'item.readAt': localNow()
      })
    } catch (e) {
      // request 已提示
    }
  }
})

function localNow() {
  const d = new Date()
  const pad = (n) => (n < 10 ? `0${n}` : `${n}`)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
