const { otaApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { confirm, toastOk } = require('../../utils/nav')
const {
  TASK_STATUS,
  TASK_TONE,
  JOB_STATUS,
  JOB_TONE,
  STRATEGY,
  fmtTime,
  pct
} = require('../../utils/format')

Page({
  data: {
    id: null,
    task: null,
    jobs: [],
    failDevices: [],
    loading: true,
    notFound: false,
    refreshing: false,
    canManage: false,
    canPause: false,
    canResume: false,
    canPush: false,
    canRetry: false,
    canCancel: false
  },

  onLoad(options) {
    this.setData({
      id: options && options.id,
      canManage: hasPerm('ota:manage')
    })
    if (!hasPerm('ota:view')) {
      this.setData({ loading: false, notFound: true })
      return
    }
    this.load()
  },

  onShow() {
    if (this._shownOnce && this.data.task) this.load()
    this._shownOnce = true
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh()).catch(() => wx.stopPullDownRefresh())
  },

  load() {
    const id = this.data.id
    return Promise.all([
      otaApi.detail(id),
      otaApi.jobs(id).catch(() => ({ jobs: [] }))
    ])
      .then(([detail, jobsData]) => {
        const merged = Object.assign({}, detail || {})
        const summary = (jobsData && jobsData.task) || {}
        Object.keys(summary).forEach((key) => {
          if (merged[key] === undefined || merged[key] === null) merged[key] = summary[key]
        })

        const total = merged.total || 0
        const done = merged.done || 0
        const failed = merged.failed || 0
        const status = merged.status

        const task = Object.assign({}, merged, {
          statusText: TASK_STATUS[status] || status,
          statusTone: TASK_TONE[status] || 'muted',
          strategyText: STRATEGY[merged.strategy] || merged.strategy || '--',
          progress: pct(done, total),
          donePct: total ? Math.round((done / total) * 100) : 0,
          failedPct: total ? Math.round((failed / total) * 100) : 0,
          running: merged.running || 0,
          retry: merged.retry === undefined ? 3 : merged.retry,
          timeout: merged.timeout === undefined ? 300 : merged.timeout,
          scheduledText: fmtTime(merged.scheduled_at),
          createdText: fmtTime(merged.created_at)
        })

        const failDevices = (merged.failDevices || []).map((f, i) => ({
          key: `${f.device || 'device'}-${i}`,
          device: f.device || '--',
          reason: f.reason || '',
          time: fmtTime(f.time)
        }))

        const jobs = ((jobsData && jobsData.jobs) || []).map((j) => ({
          id: j.id,
          device_name: j.device_name || '--',
          statusText: j.status_text || JOB_STATUS[j.status] || j.status,
          tone: JOB_TONE[j.status] || 'muted',
          progress: j.progress === undefined ? 0 : j.progress,
          error_msg: j.error_msg || '',
          pushedText: j.pushed_at ? fmtTime(j.pushed_at) : '',
          completedText: j.completed_at ? fmtTime(j.completed_at) : ''
        }))

        this.setData({
          task,
          jobs,
          failDevices,
          loading: false,
          notFound: false,
          canPause: status === 'running',
          canResume: status === 'paused',
          canPush: status !== 'cancelled' && status !== 'completed',
          canRetry: status === 'running' || status === 'paused',
          canCancel: status !== 'cancelled' && status !== 'completed'
        })
      })
      .catch(() => {
        this.setData({ loading: false, notFound: true })
      })
  },

  refresh() {
    if (this.data.refreshing) return
    this.setData({ refreshing: true })
    this.load().finally(() => this.setData({ refreshing: false }))
  },

  async act(e) {
    const type = e.currentTarget.dataset.type
    const task = this.data.task
    if (!task) return

    const configs = {
      pause: { title: '暂停任务', content: '确认暂停该 OTA 任务？', confirmText: '暂停', danger: false },
      resume: { title: '恢复任务', content: '确认恢复该 OTA 任务？', confirmText: '恢复', danger: false },
      push: { title: '重新推送', content: '确认向未完成设备重新推送升级？', confirmText: '推送', danger: false },
      retry: { title: '重试失败设备', content: '确认重置失败设备并重新推送？', confirmText: '重试', danger: false },
      cancel: { title: '取消任务', content: '确认取消该 OTA 任务？已下发设备不受影响。', confirmText: '取消任务', danger: true }
    }
    const cfg = configs[type]
    if (!cfg) return

    const ok = await confirm(cfg)
    if (!ok) return

    const call = {
      pause: () => otaApi.pause(task.id),
      resume: () => otaApi.resume(task.id),
      push: () => otaApi.push(task.id, false),
      retry: () => otaApi.push(task.id, true),
      cancel: () => otaApi.cancel(task.id)
    }[type]

    try {
      const result = await call()
      toastOk((result && result.message) || '操作成功')
      this.load()
    } catch (err) {
      // request 已提示
    }
  }
})
