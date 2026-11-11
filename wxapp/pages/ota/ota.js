const { otaApi, firmwareApi, deviceApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { go, toast } = require('../../utils/nav')
const { TASK_STATUS, TASK_TONE, STRATEGY, fmtTime, pct } = require('../../utils/format')

const PAGE_SIZE = 20

const SCOPE_OPTIONS = [
  { label: '全部设备', value: '全部设备' },
  { label: '灰度组', value: '灰度组' },
  { label: '指定设备', value: '指定设备' }
]
const STRATEGY_OPTIONS = [
  { label: '立即', value: 'immediate' },
  { label: '计划', value: 'scheduled' }
]

function todayStr() {
  const d = new Date()
  const pad = (n) => (n < 10 ? `0${n}` : `${n}`)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function emptyForm() {
  return {
    name: '',
    product_name: '',
    product_id: null,
    firmware_id: '',
    firmware_version: '',
    scope: '全部设备',
    group_id: null,
    strategy: 'immediate',
    scheduled_date: '',
    scheduled_time: '',
    retry: 3,
    timeout: 300
  }
}

Page({
  data: {
    statusTabs: [
      { label: '全部', value: '' },
      { label: '进行中', value: 'running' },
      { label: '已完成', value: 'completed' },
      { label: '已暂停', value: 'paused' },
      { label: '已取消', value: 'cancelled' }
    ],
    search: '',
    status: '',
    list: [],
    page: 1,
    total: 0,
    hasMore: true,
    loading: false,
    noPerm: false,
    canManage: false,

    scopeOptions: SCOPE_OPTIONS,
    strategyOptions: STRATEGY_OPTIONS,
    today: todayStr(),

    formVisible: false,
    saving: false,
    form: emptyForm(),
    deviceNamesInput: '',
    products: [],
    firmwares: [],
    groups: [],
    pickerGroups: [],
    selectedGroupName: '',
    selectedFwLabel: ''
  },

  onShow() {
    const canView = hasPerm('ota:view')
    this.setData({
      noPerm: !canView,
      canManage: hasPerm('ota:manage')
    })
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
    return otaApi
      .list({
        search: this.data.search,
        status: this.data.status,
        page: this.data.page,
        pageSize: PAGE_SIZE
      })
      .then((data) => {
        const rows = ((data && data.list) || []).map((t, i) => {
          const total = t.total || 0
          const done = t.done || 0
          const failed = t.failed || 0
          return {
            id: t.id,
            name: t.name || '--',
            status: t.status,
            statusText: TASK_STATUS[t.status] || t.status,
            statusTone: TASK_TONE[t.status] || 'muted',
            firmware_version: t.firmware_version || '--',
            product_name: t.product_name || '',
            scope: t.scope || '--',
            strategyText: STRATEGY[t.strategy] || t.strategy || '--',
            total,
            done,
            failed,
            progress: pct(done, total),
            donePct: total ? Math.round((done / total) * 100) : 0,
            failedPct: total ? Math.round((failed / total) * 100) : 0,
            time: fmtTime(t.created_at),
            animDelay: (i % 10) * 40
          }
        })
        const list = append ? this.data.list.concat(rows) : rows
        const totalCount = (data && data.total) || 0
        this.setData({
          list,
          total: totalCount,
          hasMore: list.length < totalCount,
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

  onSearchInput(e) {
    this.setData({ search: e.detail.value })
  },

  switchStatus(e) {
    const value = e.currentTarget.dataset.value
    if (value === this.data.status) return
    this.setData({ status: value })
    this.reload()
  },

  goDetail(e) {
    go(`/pages/ota/detail?id=${e.currentTarget.dataset.id}`)
  },

  /* ---------------- 创建 ---------------- */

  openCreate() {
    this.setData({
      formVisible: true,
      form: emptyForm(),
      deviceNamesInput: '',
      selectedGroupName: '',
      selectedFwLabel: '',
      firmwares: []
    })
    this.loadProducts()
    this.loadGroups()
  },

  closeCreate() {
    this.setData({ formVisible: false })
  },

  loadProducts() {
    if (this.data.products.length) return
    firmwareApi
      .products()
      .then((products) => this.setData({ products: products || [] }))
      .catch(() => this.setData({ products: [] }))
  },

  loadGroups() {
    if (this.data.pickerGroups.length) return
    deviceApi
      .groups()
      .then((groups) => {
        const flat = []
        const walk = (nodes, depth) => {
          (nodes || []).forEach((node) => {
            flat.push({ id: node.id, label: `${'　'.repeat(depth)}${node.name}` })
            if (node.children && node.children.length) walk(node.children, depth + 1)
          })
        }
        walk(groups || [], 0)
        this.setData({ groups: groups || [], pickerGroups: flat })
      })
      .catch(() => this.setData({ groups: [], pickerGroups: [] }))
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onDeviceNamesInput(e) {
    this.setData({ deviceNamesInput: e.detail.value })
  },

  onPickProduct(e) {
    const product = this.data.products[Number(e.detail.value)]
    if (!product) return
    this.setData({
      'form.product_name': product.name,
      'form.product_id': product.id,
      'form.firmware_id': '',
      'form.firmware_version': '',
      firmwares: [],
      selectedFwLabel: ''
    })
    firmwareApi
      .list({ product: product.name, status: 'published', pageSize: 50 })
      .then((data) => {
        const firmwares = ((data && data.list) || []).map((f) => ({
          id: f.id,
          version: f.version,
          label: `v${f.version} · ${f.name}`
        }))
        this.setData({ firmwares })
      })
      .catch(() => this.setData({ firmwares: [] }))
  },

  onPickFirmware(e) {
    const fw = this.data.firmwares[Number(e.detail.value)]
    if (!fw) return
    this.setData({
      'form.firmware_id': fw.id,
      'form.firmware_version': fw.version,
      selectedFwLabel: fw.label
    })
  },

  onPickScope(e) {
    const scope = e.currentTarget.dataset.value
    this.setData({ 'form.scope': scope })
    if (scope === '灰度组') this.loadGroups()
  },

  onPickGroup(e) {
    const group = this.data.pickerGroups[Number(e.detail.value)]
    if (!group) return
    this.setData({
      'form.group_id': group.id,
      selectedGroupName: group.label.trim()
    })
  },

  onPickStrategy(e) {
    const strategy = e.currentTarget.dataset.value
    const patch = { 'form.strategy': strategy }
    if (strategy === 'scheduled' && !this.data.form.scheduled_date) {
      patch['form.scheduled_date'] = todayStr()
      patch['form.scheduled_time'] = '02:00'
    }
    this.setData(patch)
  },

  onDateChange(e) {
    this.setData({ 'form.scheduled_date': e.detail.value })
  },

  onTimeChange(e) {
    this.setData({ 'form.scheduled_time': e.detail.value })
  },

  save() {
    if (this.data.saving) return
    const form = this.data.form
    if (!form.name) return toast('请输入任务名称')
    if (!form.product_name) return toast('请选择产品')
    if (!form.firmware_id) return toast('请选择目标固件')
    if (form.scope === '灰度组' && !form.group_id) return toast('请选择灰度分组')

    const names = String(this.data.deviceNamesInput || '')
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean)

    if (form.scope === '指定设备' && !names.length) return toast('请填写设备 SN')
    if (form.strategy === 'scheduled' && (!form.scheduled_date || !form.scheduled_time)) {
      return toast('请选择计划时间')
    }

    const payload = {
      name: form.name,
      firmware_id: form.firmware_id,
      firmware_version: form.firmware_version,
      product_name: form.product_name,
      scope: form.scope,
      strategy: form.strategy,
      retry: Number(form.retry) || 3,
      timeout: Number(form.timeout) || 300,
      scheduled_at: form.strategy === 'scheduled'
        ? `${form.scheduled_date} ${form.scheduled_time}:00`
        : '',
      device_names: form.scope === '指定设备' ? names : [],
      group_id: form.scope === '灰度组' ? form.group_id : null
    }

    this.setData({ saving: true })
    otaApi
      .create(payload)
      .then((result) => {
        // 后端 message 在 envelope 顶层；request 只解包 data，这里用 pushed 组装提示
        const pushed = result && result.pushed
        toast(pushed > 0 ? `已向 ${pushed} 台在线设备推送` : '任务已创建')
        this.setData({ formVisible: false })
        this.reload()
      })
      .catch(() => {})
      .finally(() => this.setData({ saving: false }))
  }
})
