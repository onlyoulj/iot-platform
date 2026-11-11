const { deviceApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { go, takePendingFilter, confirm, toast, toastOk } = require('../../utils/nav')
const {
  DEVICE_STATUS,
  DEVICE_TONE,
  fmtFirmware
} = require('../../utils/format')

const PAGE_SIZE = 20

function emptyForm() {
  return {
    name: '',
    device_name: '',
    product_name: '',
    product_id: null,
    firmware_version: '',
    location: '',
    group_id: null
  }
}

Page({
  data: {
    statusTabs: [
      { label: '全部', value: '' },
      { label: '在线', value: 'online' },
      { label: '离线', value: 'offline' },
      { label: '未激活', value: 'inactive' }
    ],
    deviceStatusText: DEVICE_STATUS,
    deviceTone: DEVICE_TONE,

    search: '',
    status: '',
    groupId: '',
    list: [],
    page: 1,
    total: 0,
    hasMore: true,
    loading: false,

    groups: [],
    flatGroups: [],
    groupTotalCount: 0,
    currentGroupName: '',
    showGroups: false,

    products: [],
    pickerGroups: [],
    selectedGroupName: '',

    formVisible: false,
    editing: false,
    saving: false,
    form: emptyForm(),

    canEdit: false,
    canDelete: false,
    noPerm: false
  },

  onShow() {
    const canView = hasPerm('device:view')
    this.setData({
      canEdit: hasPerm('device:edit'),
      canDelete: hasPerm('device:delete'),
      noPerm: !canView
    })
    if (!canView) return

    this.consumeFilter()
    this.reload()
    if (!this.data.groups.length) this.loadGroups()
  },

  onPullDownRefresh() {
    this.reload().then(() => wx.stopPullDownRefresh()).catch(() => wx.stopPullDownRefresh())
  },

  onReachBottom() {
    if (!this.data.hasMore || this.data.loading) return
    this.setData({ page: this.data.page + 1 })
    this.load(true)
  },

  consumeFilter() {
    const filter = takePendingFilter()
    if (filter.status !== undefined) {
      this.setData({ status: filter.status })
    }
    if (filter.group_id !== undefined) {
      this.setData({ groupId: filter.group_id })
    }
  },

  load(append) {
    if (this.data.loading) return Promise.resolve()
    this.setData({ loading: true })
    const params = {
      search: this.data.search,
      status: this.data.status,
      page: this.data.page,
      pageSize: PAGE_SIZE
    }
    if (this.data.groupId !== '') params.group_id = this.data.groupId

    return deviceApi
      .list(params)
      .then((data) => {
        const rows = ((data && data.list) || []).map((d, i) => Object.assign({}, d, {
          animDelay: (i % 10) * 40,
          firmwareText: fmtFirmware(d.firmware_version)
        }))
        const list = append ? this.data.list.concat(rows) : rows
        const total = (data && data.total) || 0
        this.setData({
          list,
          total,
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

  onSearchInput(e) {
    this.setData({ search: e.detail.value })
  },

  switchStatus(e) {
    const value = e.currentTarget.dataset.value
    if (value === this.data.status) return
    this.setData({ status: value })
    this.reload()
  },

  toggleGroups() {
    if (!this.data.showGroups && !this.data.groups.length) this.loadGroups()
    this.setData({ showGroups: !this.data.showGroups })
  },

  closeGroups() {
    this.setData({ showGroups: false })
  },

  chooseGroup(e) {
    const gid = e.currentTarget.dataset.gid
    this.setData({
      groupId: gid,
      showGroups: false,
      currentGroupName: this.groupName(gid)
    })
    this.reload()
  },

  groupName(gid) {
    if (gid === '') return ''
    if (gid === '0') return '未分组'
    const hit = this.data.flatGroups.find((g) => String(g.id) === String(gid))
    return hit ? hit.name : ''
  },

  loadGroups() {
    return deviceApi
      .groups()
      .then((groups) => {
        const flatGroups = []
        const walk = (nodes, depth) => {
          (nodes || []).forEach((node) => {
            flatGroups.push(Object.assign({}, node, { depth, idStr: String(node.id) }))
            if (node.children && node.children.length) walk(node.children, depth + 1)
          })
        }
        walk(groups || [], 0)
        const groupTotalCount = flatGroups.reduce((sum, g) => sum + (g.device_count || 0), 0)
        const pickerGroups = [{ id: null, label: '未分组' }].concat(
          flatGroups.map((g) => ({ id: g.id, label: `${'　'.repeat(g.depth)}${g.name}` }))
        )
        const gid = this.data.groupId
        const currentHit = flatGroups.find((g) => g.idStr === String(gid))
        const currentGroupName = gid === '' ? '' : (gid === '0' ? '未分组' : (currentHit ? currentHit.name : ''))
        this.setData({
          groups: groups || [],
          flatGroups,
          groupTotalCount,
          pickerGroups,
          currentGroupName
        })
      })
      .catch(() => {
        this.setData({ groups: [], flatGroups: [], groupTotalCount: 0, pickerGroups: [] })
      })
  },

  loadProducts() {
    if (this.data.products.length) return Promise.resolve()
    return deviceApi
      .products()
      .then((products) => this.setData({ products: products || [] }))
      .catch(() => this.setData({ products: [] }))
  },

  goDetail(e) {
    go(`/pages/devices/detail?id=${e.currentTarget.dataset.id}`)
  },

  /* ---------------- 表单 ---------------- */

  openCreate() {
    this.setData({
      editing: false,
      form: emptyForm(),
      selectedGroupName: '',
      formVisible: true
    })
    this.loadProducts()
    if (!this.data.groups.length) this.loadGroups()
  },

  openEdit(e) {
    const id = Number(e.currentTarget.dataset.id)
    const d = this.data.list.find((x) => Number(x.id) === id)
    if (!d) return
    const group = this.data.flatGroups.find((g) => String(g.id) === String(d.group_id))
    this.setData({
      editing: true,
      form: {
        id: d.id,
        name: d.name || '',
        device_name: d.device_name || '',
        product_name: d.product_display_name || d.product_name || '',
        product_id: d.product_id || null,
        firmware_version: d.firmware_version || '',
        location: d.location || '',
        group_id: d.group_id || null
      },
      selectedGroupName: group ? group.name : '',
      formVisible: true
    })
    this.loadProducts()
    if (!this.data.groups.length) this.loadGroups()
  },

  closeForm() {
    this.setData({ formVisible: false })
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onPickProduct(e) {
    const product = this.data.products[Number(e.detail.value)]
    if (!product) return
    this.setData({
      'form.product_name': product.name,
      'form.product_id': product.id
    })
  },

  onPickGroup(e) {
    const group = this.data.pickerGroups[Number(e.detail.value)]
    if (!group) return
    this.setData({
      'form.group_id': group.id,
      selectedGroupName: group.id ? group.label.trim() : ''
    })
  },

  saveDevice() {
    if (this.data.saving) return
    const form = this.data.form
    if (!form.name || !form.device_name || !form.product_name) {
      return toast('请填写必填项')
    }
    this.setData({ saving: true })

    const payload = Object.assign({}, form)
    delete payload.id
    delete payload.animDelay
    const isEdit = this.data.editing
    if (isEdit) delete payload.device_name

    const request = isEdit ? deviceApi.update(form.id, payload) : deviceApi.create(payload)
    request
      .then(() => {
        toastOk('保存成功')
        this.setData({ formVisible: false })
        this.reload()
      })
      .catch(() => {})
      .finally(() => this.setData({ saving: false }))
  },

  async confirmDelete(e) {
    const id = Number(e.currentTarget.dataset.id)
    const d = this.data.list.find((x) => Number(x.id) === id)
    if (!d) return
    const ok = await confirm({
      title: '删除设备',
      content: `确认删除设备「${d.name || d.device_name}」？此操作不可恢复。`,
      confirmText: '删除',
      danger: true
    })
    if (!ok) return
    try {
      await deviceApi.remove(id)
      toastOk('已删除')
      this.reload()
    } catch (err) {
      // request 已提示
    }
  }
})
