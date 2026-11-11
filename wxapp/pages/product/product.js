const { productApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { go, confirm, toast, toastOk } = require('../../utils/nav')

const NODE_TYPES = ['直连设备', '网关子设备', '网关']
const NET_TYPES = ['WiFi', 'Zigbee', '蓝牙', 'WiFi/以太网', 'WiFi/蓝牙', '以太网', 'LoRa', '4G']
const DATA_FORMATS = ['JSON', '一机一密(透传)']

function emptyForm() {
  return {
    name: '',
    node_type: '直连设备',
    net_type: 'WiFi',
    data_format: 'JSON',
    desc: ''
  }
}

Page({
  data: {
    keyword: '',
    list: [],
    visibleList: [],
    loading: false,
    noPerm: false,
    canManage: false,

    nodeTypes: NODE_TYPES,
    netTypes: NET_TYPES,
    dataFormats: DATA_FORMATS,
    formVisible: false,
    creating: false,
    form: emptyForm()
  },

  onShow() {
    const canView = hasPerm('product:view')
    this.setData({
      noPerm: !canView,
      canManage: hasPerm('product:manage')
    })
    if (!canView) return
    this.load()
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh()).catch(() => wx.stopPullDownRefresh())
  },

  load() {
    this.setData({ loading: true })
    return productApi
      .list()
      .then((rows) => {
        const list = (rows || []).map((p, i) => ({
          id: p.id,
          name: p.name || '--',
          key: p.key || '',
          node_type: p.node_type || '--',
          net_type: p.net_type || '--',
          data_format: p.data_format || '--',
          desc: p.desc || '',
          color: p.color || '',
          device_count: p.device_count || 0,
          firmware_count: p.firmware_count || 0,
          online_rate: p.online_rate,
          initial: String(p.name || 'P').slice(0, 1).toUpperCase(),
          animDelay: (i % 10) * 40
        }))
        this.setData({ list, loading: false })
        this.applyFilter()
      })
      .catch(() => {
        this.setData({ list: [], visibleList: [], loading: false })
      })
  },

  onSearchInput(e) {
    this.setData({ keyword: e.detail.value })
    this.applyFilter()
  },

  applyFilter() {
    const keyword = String(this.data.keyword || '').trim().toLowerCase()
    const visibleList = keyword
      ? this.data.list.filter((p) => String(p.name).toLowerCase().indexOf(keyword) !== -1)
      : this.data.list
    this.setData({ visibleList })
  },

  goDetail(e) {
    go(`/pages/product/detail?id=${e.currentTarget.dataset.id}`)
  },

  openCreate() {
    this.setData({ formVisible: true, form: emptyForm() })
  },

  closeForm() {
    this.setData({ formVisible: false })
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onPickNode(e) {
    this.setData({ 'form.node_type': NODE_TYPES[Number(e.detail.value)] })
  },

  onPickNet(e) {
    this.setData({ 'form.net_type': NET_TYPES[Number(e.detail.value)] })
  },

  onPickFormat(e) {
    this.setData({ 'form.data_format': DATA_FORMATS[Number(e.detail.value)] })
  },

  handleCreate() {
    if (this.data.creating) return
    const form = this.data.form
    const name = String(form.name || '').trim()
    if (!name) return toast('请输入产品名称')
    this.setData({ creating: true })
    productApi
      .create(Object.assign({}, form, { name }))
      .then(() => {
        toastOk('产品已创建')
        this.setData({ formVisible: false })
        this.load()
      })
      .catch(() => {})
      .finally(() => this.setData({ creating: false }))
  },

  async handleDelete(e) {
    const id = Number(e.currentTarget.dataset.id)
    const product = this.data.list.find((p) => Number(p.id) === id)
    if (!product) return
    if (product.device_count) return toast('该产品下还有设备，无法删除')
    const ok = await confirm({
      title: '删除产品',
      content: `确认删除产品「${product.name}」？此操作不可恢复。`,
      confirmText: '删除',
      danger: true
    })
    if (!ok) return
    try {
      await productApi.remove(id)
      toastOk('已删除')
      this.load()
    } catch (err) {
      // request 已提示
    }
  }
})
