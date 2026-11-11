const { productApi, deviceApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { confirm, toast, toastOk } = require('../../utils/nav')
const { DEVICE_STATUS, DEVICE_TONE, text, fmtTime } = require('../../utils/format')

const NODE_TYPES = ['直连设备', '网关子设备', '网关']
const NET_TYPES = ['WiFi', 'Zigbee', '蓝牙', 'WiFi/以太网', 'WiFi/蓝牙', '以太网', 'LoRa', '4G']
const DATA_FORMATS = ['JSON', '一机一密(透传)']
const DATA_TYPE_TEXT = { int: '整数', float: '浮点', bool: '布尔', string: '字符串', enum: '枚举' }
const ACCESS_TEXT = { r: '只读', w: '只写', rw: '读写' }

Page({
  data: {
    id: null,
    product: null,
    devices: [],
    properties: [],
    initial: 'P',
    createdText: '',
    loading: true,
    notFound: false,
    canManage: false,

    nodeTypes: NODE_TYPES,
    netTypes: NET_TYPES,
    dataFormats: DATA_FORMATS,
    editVisible: false,
    saving: false,
    form: {
      name: '',
      node_type: '直连设备',
      net_type: 'WiFi',
      data_format: 'JSON',
      desc: ''
    }
  },

  onLoad(options) {
    this.setData({
      id: Number(options && options.id),
      canManage: hasPerm('product:manage')
    })
    if (!hasPerm('product:view')) {
      this.setData({ loading: false, notFound: true })
      return
    }
    this.load()
  },

  onShow() {
    if (this._shownOnce && this.data.product) this.load()
    this._shownOnce = true
  },

  load() {
    const id = this.data.id
    return productApi
      .detail(id)
      .then((product) => {
        this.setData({
          product,
          initial: String(product.name || 'P').slice(0, 1).toUpperCase(),
          createdText: fmtTime(product.created_at),
          loading: false,
          notFound: false
        })
        return Promise.all([
          productApi.properties(id).catch(() => []),
          deviceApi.list({ product: product.name, pageSize: 100 }).catch(() => ({ list: [] }))
        ]).then(([properties, deviceData]) => {
          this.setData({
            properties: (properties || []).map((p) => ({
              name: p.name || p.identifier || '--',
              identifier: p.identifier || '',
              dataTypeText: DATA_TYPE_TEXT[p.data_type] || p.data_type || '--',
              accessText: ACCESS_TEXT[p.access_mode] || p.access_mode || '--'
            })),
            devices: ((deviceData && deviceData.list) || []).map((d) => ({
              id: d.id,
              name: d.name,
              device_name: d.device_name || '',
              tone: DEVICE_TONE[d.status] || 'muted',
              statusText: text(DEVICE_STATUS, d.status)
            }))
          })
        })
      })
      .catch(() => {
        this.setData({ loading: false, notFound: true })
      })
  },

  goFirmware() {
    const product = this.data.product
    if (!product) return
    wx.navigateTo({ url: `/pages/firmware/firmware?product=${encodeURIComponent(product.name)}` })
  },

  goDevice(e) {
    wx.navigateTo({ url: `/pages/devices/detail?id=${e.currentTarget.dataset.id}` })
  },

  openEdit() {
    const p = this.data.product
    if (!p) return
    this.setData({
      editVisible: true,
      form: {
        name: p.name || '',
        node_type: p.node_type || '直连设备',
        net_type: p.net_type || 'WiFi',
        data_format: p.data_format || 'JSON',
        desc: p.desc || ''
      }
    })
  },

  closeEdit() {
    this.setData({ editVisible: false })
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

  saveEdit() {
    if (this.data.saving) return
    const form = this.data.form
    if (!String(form.name || '').trim()) return toast('请输入产品名称')
    this.setData({ saving: true })
    productApi
      .update(this.data.id, form)
      .then(() => {
        toastOk('已保存')
        this.setData({ editVisible: false })
        this.load()
      })
      .catch(() => {})
      .finally(() => this.setData({ saving: false }))
  },

  async handleDelete() {
    const product = this.data.product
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
      await productApi.remove(this.data.id)
      toastOk('已删除')
      setTimeout(() => {
        wx.navigateBack({
          fail() {
            wx.switchTab({ url: '/pages/product/product' })
          }
        })
      }, 600)
    } catch (e) {
      // request 已提示
    }
  }
})
