const { firmwareApi } = require('../../utils/api')
const { hasPerm } = require('../../utils/auth')
const { confirm, toast, toastOk } = require('../../utils/nav')
const { FW_STATUS, FW_TONE, fmtTime, fmtSize } = require('../../utils/format')

const PAGE_SIZE = 20
const SIGN_ALGOS = ['SHA256', 'MD5', 'none']

function emptyForm() {
  return {
    name: '',
    version: '',
    product_name: '',
    product_id: null,
    sign_algo: 'SHA256',
    desc: ''
  }
}

Page({
  data: {
    statusTabs: [
      { label: '全部', value: '' },
      { label: '已发布', value: 'published' },
      { label: '草稿', value: 'draft' },
      { label: '废弃', value: 'deprecated' }
    ],
    search: '',
    status: '',
    productFilter: '',
    list: [],
    page: 1,
    total: 0,
    hasMore: true,
    loading: false,
    noPerm: false,
    canManage: false,

    signAlgos: SIGN_ALGOS,
    formVisible: false,
    uploading: false,
    uploadProgress: 0,
    form: emptyForm(),
    products: [],
    file: null,
    fileSizeText: ''
  },

  onLoad(options) {
    let product = ''
    if (options && options.product) {
      try {
        product = decodeURIComponent(options.product)
      } catch (e) {
        product = options.product
      }
    }
    this.setData({ productFilter: product })
  },

  onShow() {
    const canView = hasPerm('firmware:view')
    this.setData({
      noPerm: !canView,
      canManage: hasPerm('firmware:manage')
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
    const params = {
      search: this.data.search,
      product: this.data.productFilter,
      status: this.data.status,
      page: this.data.page,
      pageSize: PAGE_SIZE
    }
    return firmwareApi
      .list(params)
      .then((data) => {
        const rows = ((data && data.list) || []).map((f, i) => ({
          id: f.id,
          name: f.name || '--',
          version: f.version || '--',
          status: f.status,
          statusText: FW_STATUS[f.status] || f.status,
          statusTone: FW_TONE[f.status] || 'muted',
          product_name: f.product_name || '',
          device_count: f.device_count || 0,
          sizeText: fmtSize(f.file_size),
          md5Short: String(f.md5 || '--').slice(0, 10),
          time: fmtTime(f.created_at),
          desc: f.desc || '',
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

  clearProductFilter() {
    this.setData({ productFilter: '' })
    this.reload()
  },

  findFirmware(e) {
    const id = e.currentTarget.dataset.id
    return this.data.list.find((f) => String(f.id) === String(id))
  },

  async publish(e) {
    const fw = this.findFirmware(e)
    if (!fw) return
    const ok = await confirm({
      title: '发布固件',
      content: `确认发布固件「${fw.name}」v${fw.version}？发布后设备可订阅到该版本。`,
      confirmText: '发布'
    })
    if (!ok) return
    try {
      await firmwareApi.publish(fw.id)
      toastOk('已发布')
      this.reload()
    } catch (err) {}
  },

  async deprecate(e) {
    const fw = this.findFirmware(e)
    if (!fw) return
    const ok = await confirm({
      title: '废弃固件',
      content: `确认废弃固件「${fw.name}」v${fw.version}？`,
      confirmText: '废弃',
      danger: true
    })
    if (!ok) return
    try {
      await firmwareApi.deprecate(fw.id)
      toastOk('已废弃')
      this.reload()
    } catch (err) {}
  },

  async remove(e) {
    const fw = this.findFirmware(e)
    if (!fw) return
    const ok = await confirm({
      title: '删除固件',
      content: `确认删除固件「${fw.name}」v${fw.version}？此操作不可恢复。`,
      confirmText: '删除',
      danger: true
    })
    if (!ok) return
    try {
      await firmwareApi.remove(fw.id)
      toastOk('已删除')
      this.reload()
    } catch (err) {}
  },

  /* ---------------- 上传 ---------------- */

  openUpload() {
    this.setData({
      formVisible: true,
      form: emptyForm(),
      file: null,
      fileSizeText: '',
      uploadProgress: 0
    })
    this.loadProducts()
  },

  closeUpload() {
    this.setData({ formVisible: false })
  },

  loadProducts() {
    if (this.data.products.length) return
    firmwareApi
      .products()
      .then((products) => this.setData({ products: products || [] }))
      .catch(() => this.setData({ products: [] }))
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

  onPickSign(e) {
    this.setData({ 'form.sign_algo': SIGN_ALGOS[Number(e.detail.value)] })
  },

  pickFile() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      success: (res) => {
        const file = (res.tempFiles || [])[0]
        if (!file) return
        this.setData({
          file: {
            path: file.path,
            name: file.name,
            size: file.size
          },
          fileSizeText: fmtSize(file.size)
        })
      }
    })
  },

  doUpload() {
    if (this.data.uploading) return
    const form = this.data.form
    if (!form.name || !form.version || !form.product_name) {
      return toast('请填写名称、版本与产品')
    }
    if (!this.data.file) return toast('请选择固件文件')

    this.setData({ uploading: true, uploadProgress: 0 })
    firmwareApi
      .upload(
        this.data.file.path,
        {
          name: form.name,
          version: form.version,
          product_name: form.product_name,
          product_id: form.product_id ? String(form.product_id) : '',
          sign_algo: form.sign_algo,
          desc: form.desc || ''
        },
        (percent) => this.setData({ uploadProgress: percent })
      )
      .then(() => {
        toastOk('上传成功')
        this.setData({ formVisible: false, uploadProgress: 0 })
        this.reload()
      })
      .catch(() => {})
      .finally(() => this.setData({ uploading: false }))
  }
})
