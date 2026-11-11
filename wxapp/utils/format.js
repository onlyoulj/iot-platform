/**
 * 文案与格式化：设备/指令/OTA/告警/固件状态统一映射
 */

const DEVICE_STATUS = { online: '在线', offline: '离线', inactive: '未激活', fault: '故障' }
const DEVICE_TONE = { online: 'success', offline: 'danger', inactive: 'warning', fault: 'danger' }

const CMD_STATUS = { sent: '已发送', delivered: '已送达', success: '成功', failed: '失败', timeout: '超时' }
const CMD_TONE = { sent: 'primary', delivered: 'primary', success: 'success', failed: 'danger', timeout: 'warning' }

const TASK_STATUS = { pending: '待执行', running: '进行中', completed: '已完成', paused: '已暂停', cancelled: '已取消' }
const TASK_TONE = { pending: 'muted', running: 'primary', completed: 'success', paused: 'warning', cancelled: 'muted' }

const JOB_STATUS = { pending: '待推送', pushing: '已推送', upgrading: '升级中', success: '已成功', failed: '已失败' }
const JOB_TONE = { pending: 'muted', pushing: 'primary', upgrading: 'warning', success: 'success', failed: 'danger' }

const FW_STATUS = { draft: '草稿', published: '已发布', deprecated: '已废弃' }
const FW_TONE = { draft: 'warning', published: 'success', deprecated: 'muted' }

const ALERT_LEVEL = { critical: '严重', major: '重要', minor: '次要', info: '提示' }
const ALERT_LEVEL_TONE = { critical: 'danger', major: 'warning', minor: 'primary', info: 'muted' }
const ALERT_STATUS = { unhandled: '未处理', handling: '处理中', handled: '已处理' }
const ALERT_STATUS_TONE = { unhandled: 'danger', handling: 'warning', handled: 'success' }

const STRATEGY = { immediate: '立即', scheduled: '计划', window: '时间窗' }
const ACCESS_MODE = { r: '只读', w: '只写', rw: '读写' }

function text(map, value) {
  if (value === undefined || value === null || value === '') return '--'
  return map[value] || String(value)
}

function fmtTime(value) {
  if (!value) return '--'
  return String(value).slice(0, 16)
}

function fmtDate(value) {
  if (!value) return '--'
  return String(value).slice(0, 10)
}

function shortTime(value) {
  if (!value) return ''
  return String(value).slice(11, 16)
}

function fmtBattery(value) {
  if (value === undefined || value === null || value === '') return '--'
  const n = Number(value)
  if (!isFinite(n)) return '--'
  return `${Math.round(n)}%`
}

function fmtSignal(value) {
  if (value === undefined || value === null || value === '') return '--'
  const n = Number(value)
  if (!isFinite(n)) return '--'
  return String(Math.round(n))
}

function fmtFirmware(value) {
  if (!value) return '--'
  const s = String(value)
  return /^v/i.test(s) ? s : `v${s}`
}

function fmtValue(value) {
  if (value === undefined || value === null || value === '') return '--'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function fmtSize(bytes) {
  const n = Number(bytes)
  if (!isFinite(n) || n <= 0) return '--'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

function pct(done, total) {
  if (!total) return 0
  return Math.round(((done || 0) / total) * 100)
}

module.exports = {
  DEVICE_STATUS,
  DEVICE_TONE,
  CMD_STATUS,
  CMD_TONE,
  TASK_STATUS,
  TASK_TONE,
  JOB_STATUS,
  JOB_TONE,
  FW_STATUS,
  FW_TONE,
  ALERT_LEVEL,
  ALERT_LEVEL_TONE,
  ALERT_STATUS,
  ALERT_STATUS_TONE,
  STRATEGY,
  ACCESS_MODE,
  text,
  fmtTime,
  fmtDate,
  shortTime,
  fmtBattery,
  fmtSignal,
  fmtFirmware,
  fmtValue,
  fmtSize,
  pct
}
