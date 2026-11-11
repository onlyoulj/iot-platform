const { deviceApi } = require('../../utils/api')
const { getBaseUrl } = require('../../config/index')
const { hasPerm } = require('../../utils/auth')
const { copyText, toast, toastOk } = require('../../utils/nav')
const {
  DEVICE_STATUS,
  DEVICE_TONE,
  CMD_STATUS,
  CMD_TONE,
  text,
  fmtTime,
  shortTime,
  fmtBattery,
  fmtSignal,
  fmtFirmware,
  fmtValue
} = require('../../utils/format')
const { toBars, statsOf } = require('../../utils/motion')

const TABS = [
  { key: 'control', label: '远程控制' },
  { key: 'shadow', label: '设备影子' },
  { key: 'metrics', label: '指标趋势' },
  { key: 'props', label: '设备属性' },
  { key: 'timeline', label: '生命周期' }
]

const ACTIONS = [
  { label: '重启（reboot）', action: 'reboot', params: '' },
  { label: '同步时间（sync_time）', action: 'sync_time', params: '' },
  { label: '查询状态（get_status）', action: 'get_status', params: '' },
  { label: '开关（switch）', action: 'switch', params: '{"switch": true}' },
  { label: '设置上报间隔（set_config）', action: 'set_config', params: '{"interval": 60}' },
  { label: '恢复出厂（reset）', action: 'reset', params: '' },
  { label: '自定义', action: 'custom', params: '' }
]

const TIMELINE_TYPE_TEXT = {
  alert: '告警',
  command: '控制指令',
  upgrade: '固件升级',
  mqtt: 'MQTT 消息',
  shadow: '设备影子',
  lifecycle: '生命周期'
}

function timelineDetail(e) {
  if (e.type === 'command') {
    return e.detail && e.detail !== '{}' ? `参数 ${e.detail}` : ''
  }
  if (e.type === 'mqtt') {
    return e.detail ? `方向 ${e.detail === 'up' ? '上行' : '下行'}` : ''
  }
  if (e.type === 'upgrade' && e.detail) {
    return `失败原因：${e.detail}`
  }
  return e.detail || ''
}

function timelineStatus(e) {
  const map = {
    alert: { critical: '严重', major: '主要', minor: '次要', info: '提示' },
    command: { sent: '已发送', delivered: '已送达', success: '成功', failed: '失败', timeout: '超时' },
    upgrade: { pending: '等待中', pushing: '推送中', upgrading: '升级中', success: '成功', failed: '失败' },
    shadow: { desired: '期望态', reported: '上报态' },
    lifecycle: { created: '创建', active: '激活' }
  }
  return (map[e.type] && map[e.type][e.status]) || e.status || ''
}

function buildMqttRows(mqtt) {
  if (!mqtt) return []
  const rows = []
  if (mqtt.protocol) rows.push({ k: '协议', v: mqtt.protocol })
  if (mqtt.broker_host) {
    rows.push({ k: 'Broker', v: `${mqtt.broker_host}:${mqtt.broker_port || ''}` })
  }
  if (mqtt.ws_protocol || mqtt.ws_port) {
    rows.push({
      k: 'WebSocket',
      v: `${mqtt.ws_protocol || 'ws'}://${mqtt.broker_host || ''}:${mqtt.ws_port || ''}`
    })
  }
  if (mqtt.username) rows.push({ k: '用户名', v: mqtt.username })
  if (mqtt.downlink_topic) rows.push({ k: '下行主题', v: mqtt.downlink_topic })
  if (mqtt.uplink_topic) rows.push({ k: '上行主题', v: mqtt.uplink_topic })
  if (mqtt.info_topic) rows.push({ k: '信息主题', v: mqtt.info_topic })
  return rows
}

Page({
  data: {
    deviceId: null,
    device: null,
    infoRows: [],
    props: [],
    loading: true,
    noPerm: false,
    refreshing: false,
    canEdit: false,

    deviceStatusText: '--',
    deviceTone: 'muted',
    batteryText: '--',
    signalText: '--',
    firmwareText: '--',

    tabs: TABS,
    tab: 'control',

    actionOptions: ACTIONS,
    actionIndex: -1,
    currentActionLabel: '',
    isCustom: false,
    customAction: '',
    params: '',
    sending: false,
    lastCmdId: '',
    lastDelivered: false,
    commands: [],
    commandsLoaded: false,

    shadow: {},
    shadowRows: { desired: [], reported: [] },
    shadowDesiredTime: '',
    shadowReportedTime: '',
    shadowLoaded: false,

    metricRanges: [
      { label: '1小时', value: '1h' },
      { label: '6小时', value: '6h' },
      { label: '24小时', value: '24h' }
    ],
    metricRange: '1h',
    metricPoints: [],
    metricSourceText: '',
    metricsLoaded: false,
    batteryBars: [],
    signalBars: [],
    batteryStats: { min: '--', avg: '--', max: '--' },
    signalStats: { min: '--', avg: '--', max: '--' },
    axisStart: '',
    axisEnd: '',
    batteryBubble: '',
    signalBubble: '',

    timeline: [],
    timelineLoaded: false,

    docVisible: false,
    docLoading: false,
    doc: {
      subscribeUrl: '',
      subscribeTemplate: '',
      endpoints: [],
      mqttRows: []
    }
  },

  onLoad(options) {
    const id = Number(options && options.id)
    this.setData({
      deviceId: id,
      canEdit: hasPerm('device:edit')
    })
    if (!hasPerm('device:view')) {
      this.setData({ noPerm: true, loading: false })
      return
    }
    this.loadDetail()
    this.loadCommands()
  },

  onShow() {
    // onLoad 已加载首屏，之后每次回到页面刷新
    if (this._shownOnce && this.data.device) this.refresh()
    this._shownOnce = true
  },

  onPullDownRefresh() {
    this.refreshAll().finally(() => wx.stopPullDownRefresh())
  },

  onUnload() {
    if (this._metricTimer) clearTimeout(this._metricTimer)
  },

  /* ---------------- 设备详情 ---------------- */

  loadDetail() {
    return deviceApi
      .detail(this.data.deviceId)
      .then((device) => {
        this.setData({
          device,
          loading: false,
          deviceStatusText: text(DEVICE_STATUS, device.status),
          deviceTone: DEVICE_TONE[device.status] || 'muted',
          batteryText: fmtBattery(device.battery),
          signalText: fmtSignal(device.signal),
          firmwareText: fmtFirmware(device.firmware_version)
        })
        this.buildInfoRows(device)
      })
      .catch(() => {
        this.setData({ loading: false })
      })
  },

  buildInfoRows(d) {
    const rows = [
      { k: '设备 ID', v: d.id },
      {
        k: '产品',
        v: (d.product_display_name || d.product_name || '--') + (d.product_id ? ' ›' : ''),
        action: d.product_id ? 'product' : '',
        productId: d.product_id || null
      },
      { k: '分组', v: d.group_name || '未分组' },
      { k: '硬件版本', v: d.hardware_version || '--' },
      { k: 'SSID', v: d.ssid && d.ssid !== '--' ? d.ssid : '--' },
      { k: 'IP 地址', v: d.ip && d.ip !== '--' ? d.ip : '--' },
      { k: 'MAC', v: d.mac && d.mac !== '--' ? d.mac : '--' },
      { k: '安装位置', v: d.location || '--' },
      {
        k: '经纬度',
        v: d.longitude !== null && d.longitude !== undefined && d.latitude !== null && d.latitude !== undefined
          ? `${d.longitude}, ${d.latitude}`
          : '--'
      },
      { k: '激活时间', v: d.active_time ? fmtTime(d.active_time) : '未激活' },
      { k: '最近在线', v: d.last_online ? fmtTime(d.last_online) : '--' },
      { k: '信息上报', v: d.info_updated_at ? fmtTime(d.info_updated_at) : '--' },
      { k: '创建时间', v: d.created_at ? fmtTime(d.created_at) : '--' }
    ]
    const props = (d.props || []).map((p) => ({
      name: p.name,
      valueText: fmtValue(p.value),
      time: fmtTime(p.updated)
    }))
    this.setData({ infoRows: rows, props })
  },

  onInfoTap(e) {
    const row = this.data.infoRows[Number(e.currentTarget.dataset.index)]
    if (row && row.action === 'product' && row.productId) {
      wx.navigateTo({ url: `/pages/product/detail?id=${row.productId}` })
    }
  },

  copySn() {
    const d = this.data.device
    if (d) copyText(d.device_name, 'SN 已复制')
  },

  goFirmware() {
    const d = this.data.device
    const productName = d && (d.product_display_name || d.product_name)
    if (!productName) return toast('该设备未关联产品')
    wx.navigateTo({ url: `/pages/firmware/firmware?product=${encodeURIComponent(productName)}` })
  },

  switchTab(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.tab) return
    this.setData({ tab: key })
    if (key === 'control' && !this.data.commandsLoaded) this.loadCommands()
    if (key === 'shadow' && !this.data.shadowLoaded) this.loadShadow()
    if (key === 'metrics' && !this.data.metricsLoaded) this.loadMetrics(this.data.metricRange)
    if (key === 'timeline' && !this.data.timelineLoaded) this.loadTimeline()
  },

  /* ---------------- 远程控制 ---------------- */

  onPickAction(e) {
    const index = Number(e.detail.value)
    const option = ACTIONS[index]
    if (!option) return
    this.setData({
      actionIndex: index,
      currentActionLabel: option.label,
      isCustom: option.action === 'custom',
      params: option.params || '',
      customAction: ''
    })
  },

  onCustomAction(e) {
    this.setData({ customAction: e.detail.value })
  },

  onParamsInput(e) {
    this.setData({ params: e.detail.value })
  },

  loadCommands() {
    return deviceApi
      .commands(this.data.deviceId, { limit: 20 })
      .then((data) => {
        const rows = data && data.list ? data.list : (Array.isArray(data) ? data : [])
        const commands = rows.map((c, i) => ({
          key: `${c.cmd_id || 'cmd'}-${i}`,
          action: c.action || c.command || '--',
          cmdId: c.cmd_id || '',
          statusText: text(CMD_STATUS, c.status),
          tone: CMD_TONE[c.status] || 'muted',
          paramsText: c.params && c.params !== '{}' ? c.params : '',
          time: fmtTime(c.created_at),
          operator: c.operator || ''
        }))
        this.setData({ commands, commandsLoaded: true })
      })
      .catch(() => {
        this.setData({ commands: [], commandsLoaded: true })
      })
  },

  sendCommand() {
    if (this.data.sending) return
    if (!this.data.canEdit) return toast('当前账号无设备控制权限')

    const option = ACTIONS[this.data.actionIndex]
    const action = this.data.isCustom
      ? this.data.customAction.trim()
      : (option && option.action)
    if (!action) return toast('请填写动作名称')

    let parsed
    const raw = String(this.data.params || '').trim()
    if (raw) {
      try {
        parsed = JSON.parse(raw)
      } catch (e) {
        return toast('参数必须是合法 JSON')
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return toast('参数必须是 JSON 对象')
      }
    }

    this.setData({ sending: true })
    deviceApi
      .command(this.data.deviceId, {
        action,
        // 兼容尚未升级的旧后端：旧版只读 command
        command: action,
        params: parsed
      })
      .then((res) => {
        this.setData({
          lastCmdId: (res && res.cmd_id) || '',
          lastDelivered: !!(res && res.delivered)
        })
        toastOk('指令已下发')
        setTimeout(() => this.loadCommands(), 1200)
      })
      .catch(() => {})
      .finally(() => this.setData({ sending: false }))
  },

  /* ---------------- 设备影子 ---------------- */

  loadShadow() {
    return deviceApi
      .shadow(this.data.deviceId)
      .then((shadow) => {
        const sh = shadow || {}
        const rows = (obj) => Object.keys(obj || {}).map((k) => ({ k, v: fmtValue(obj[k]) }))
        this.setData({
          shadow: sh,
          shadowRows: {
            desired: rows(sh.desired),
            reported: rows(sh.reported)
          },
          shadowDesiredTime: fmtTime(sh.desired_updated_at),
          shadowReportedTime: fmtTime(sh.reported_updated_at),
          shadowLoaded: true
        })
      })
      .catch(() => {
        this.setData({
          shadow: {},
          shadowRows: { desired: [], reported: [] },
          shadowLoaded: true
        })
      })
  },

  /* ---------------- 指标趋势 ---------------- */

  loadMetrics(range) {
    return deviceApi
      .metrics(this.data.deviceId, range)
      .then((data) => {
        const points = (data && data.points) || []
        const batteryValues = points.map((p) => p.battery)
        const signalValues = points.map((p) => p.signal)
        this.setData({
          metricPoints: points,
          metricSourceText: data && data.source === 'redis' ? 'Redis 热窗口' : 'SQLite 底座',
          batteryBars: toBars(batteryValues, { absMax: 100 }),
          signalBars: toBars(signalValues),
          batteryStats: statsOf(batteryValues),
          signalStats: statsOf(signalValues),
          axisStart: points.length ? shortTime(points[0].time) : '',
          axisEnd: points.length ? shortTime(points[points.length - 1].time) : '',
          metricsLoaded: true
        })
      })
      .catch(() => {
        this.setData({
          metricPoints: [],
          batteryBars: [],
          signalBars: [],
          metricsLoaded: true
        })
      })
  },

  changeRange(e) {
    const range = e.currentTarget.dataset.value
    if (range === this.data.metricRange) return
    this.setData({
      metricRange: range,
      batteryBubble: '',
      signalBubble: ''
    })
    this.loadMetrics(range)
  },

  onBatteryTap(e) {
    this.showMetricBubble('battery', e.detail.index)
  },

  onSignalTap(e) {
    this.showMetricBubble('signal', e.detail.index)
  },

  showMetricBubble(kind, barIndex) {
    const points = this.data.metricPoints
    const bars = kind === 'battery' ? this.data.batteryBars : this.data.signalBars
    const total = points.length
    if (!total || !bars.length) return
    const index = total <= bars.length
      ? barIndex
      : Math.min(total - 1, Math.floor((barIndex * total) / bars.length))
    const point = points[index]
    if (!point) return
    const value = kind === 'battery' ? point.battery : point.signal
    const label = kind === 'battery' ? '电量' : '信号'
    const unit = kind === 'battery' ? '%' : ' dBm'
    const valueText = value === null || value === undefined ? '--' : value
    const field = kind === 'battery' ? 'batteryBubble' : 'signalBubble'
    this.setData({ [field]: `${shortTime(point.time)}  ${label} ${valueText}${unit}` })
    if (this._metricTimer) clearTimeout(this._metricTimer)
    this._metricTimer = setTimeout(() => {
      this.setData({ batteryBubble: '', signalBubble: '' })
    }, 2500)
  },

  /* ---------------- 生命周期 ---------------- */

  loadTimeline() {
    return deviceApi
      .timeline(this.data.deviceId, { limit: 50 })
      .then((data) => {
        const timeline = (data || []).map((e, i) => ({
          key: i,
          type: e.type,
          dotClass: `tl-${e.type}`,
          title: `${TIMELINE_TYPE_TEXT[e.type] || e.type} · ${e.title || ''}`,
          detail: timelineDetail(e),
          time: fmtTime(e.time),
          statusText: e.status && e.type !== 'mqtt' ? timelineStatus(e) : '',
          delay: (i % 10) * 35
        }))
        this.setData({ timeline, timelineLoaded: true })
      })
      .catch(() => {
        this.setData({ timeline: [], timelineLoaded: true })
      })
  },

  /* ---------------- 接入文档 ---------------- */

  buildDoc() {
    const d = this.data.device
    const id = d ? d.id : ''
    const base = getBaseUrl().replace(/\/api$/, '')
    const subscribe = `${base}/api/subscribe/${id}?token={订阅token}`
    return {
      subscribeUrl: subscribe,
      subscribeTemplate: `${subscribe}&current_version={version}`,
      endpoints: [
        {
          label: '固件信息订阅',
          text: `GET  /api/subscribe/${id}?token=…`,
          copy: subscribe
        },
        {
          label: '固件下载',
          text: `GET  /api/subscribe/${id}/download?token=…`,
          copy: `${base}/api/subscribe/${id}/download?token={订阅token}`
        },
        {
          label: '升级结果上报',
          text: `POST /api/subscribe/${id}/report`,
          copy: `${base}/api/subscribe/${id}/report`
        },
        {
          label: '设备信息上报',
          text: `POST /api/subscribe/${id}/info`,
          copy: `${base}/api/subscribe/${id}/info`
        }
      ],
      mqttRows: this.data.doc.mqttRows || []
    }
  },

  openDoc() {
    if (!this.data.device) return
    this.setData({
      docVisible: true,
      doc: this.buildDoc()
    })
    if (this._mqttLoaded) return
    this.setData({ docLoading: true })
    deviceApi
      .subscribeLink(this.data.deviceId)
      .then((data) => {
        this._mqttLoaded = true
        this.setData({ 'doc.mqttRows': buildMqttRows(data && data.mqtt) })
      })
      .catch(() => {})
      .finally(() => this.setData({ docLoading: false }))
  },

  closeDoc() {
    this.setData({ docVisible: false })
  },

  copyDoc(e) {
    copyText(e.currentTarget.dataset.value, '已复制')
  },

  /* ---------------- 刷新 ---------------- */

  refresh() {
    const tasks = [this.loadDetail(), this.loadCommands()]
    if (this.data.tab === 'shadow') tasks.push(this.loadShadow())
    if (this.data.tab === 'metrics') tasks.push(this.loadMetrics(this.data.metricRange))
    if (this.data.tab === 'timeline') tasks.push(this.loadTimeline())
    return Promise.all(tasks)
  },

  reloadAll() {
    if (this.data.refreshing) return
    this.setData({ refreshing: true })
    Promise.all([
      this.loadDetail(),
      this.loadCommands(),
      this.loadShadow(),
      this.loadMetrics(this.data.metricRange),
      this.loadTimeline()
    ])
      .then(() => toastOk('已刷新'))
      .catch(() => {})
      .finally(() => this.setData({ refreshing: false }))
  }
})
