/**
 * 轻量动效工具
 * - 数字滚动用 setInterval（小程序 WebView 后台会挂起 rAF）
 * - 柱状图采样：最多 24 根，避免密集不可点
 */

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3)
}

/**
 * 数字从当前值缓动到目标值
 * @param {object} page 页面实例（含 setData）
 * @param {string[]} keys 页面 data 中的数字字段
 * @param {object} target 接口返回值
 * @param {number} duration 毫秒
 */
function countUp(page, keys, target, duration = 700) {
  if (!page || !page.setData) return
  const from = {}
  const to = {}
  keys.forEach((key) => {
    const old = page.data[key]
    from[key] = typeof old === 'number' && isFinite(old) ? old : 0
    const next = target ? Number(target[key]) : 0
    to[key] = isFinite(next) ? next : 0
  })
  if (page._countTimer) clearInterval(page._countTimer)
  const start = Date.now()
  page._countTimer = setInterval(() => {
    const t = Math.min(1, (Date.now() - start) / duration)
    const e = easeOutCubic(t)
    const patch = {}
    keys.forEach((key) => {
      patch[key] = Math.round(from[key] + (to[key] - from[key]) * e)
    })
    page.setData(patch)
    if (t >= 1) {
      clearInterval(page._countTimer)
      page._countTimer = null
    }
  }, 16)
}

function stopCountUp(page) {
  if (page && page._countTimer) {
    clearInterval(page._countTimer)
    page._countTimer = null
  }
}

/** 按桶平均压缩到 max 个点 */
function downsample(values, max = 24) {
  const arr = (values || [])
    .filter((v) => v !== null && v !== undefined && v !== '' && isFinite(Number(v)))
    .map(Number)
  if (arr.length <= max) return arr
  const step = arr.length / max
  const out = []
  for (let i = 0; i < max; i++) {
    const start = Math.floor(i * step)
    const end = Math.max(start + 1, Math.floor((i + 1) * step))
    const slice = arr.slice(start, end)
    const sum = slice.reduce((a, b) => a + b, 0)
    out.push(sum / slice.length)
  }
  return out
}

/**
 * 生成柱状图数据
 * @param {number[]} values
 * @param {object} opts { absMax, maxBars, height, minHeight, delayStep }
 */
function toBars(values, opts = {}) {
  const sampled = downsample(values, opts.maxBars || 24)
  const baseHeight = opts.height || 150
  const minHeight = opts.minHeight || 8
  const delayStep = opts.delayStep || 18
  if (!sampled.length) return []
  let scale
  if (opts.absMax) {
    scale = (v) => (v / opts.absMax) * baseHeight + 6
  } else {
    const min = Math.min.apply(null, sampled)
    const max = Math.max.apply(null, sampled)
    const span = max - min || 1
    scale = (v) => ((v - min) / span) * baseHeight + minHeight
  }
  return sampled.map((v, i) => ({
    key: `b${i}`,
    height: `${Math.max(minHeight, Math.round(scale(v)))}rpx`,
    delay: Math.min(i, 20) * delayStep,
    value: Math.round(v)
  }))
}

/** 数值列的 min / avg / max（忽略空值） */
function statsOf(values) {
  const arr = (values || []).filter(
    (v) => v !== null && v !== undefined && v !== '' && isFinite(Number(v))
  )
  if (!arr.length) return { min: '--', max: '--', avg: '--' }
  const nums = arr.map(Number)
  const sum = nums.reduce((a, b) => a + b, 0)
  return {
    min: Math.min.apply(null, nums),
    max: Math.max.apply(null, nums),
    avg: Math.round(sum / nums.length)
  }
}

module.exports = {
  easeOutCubic,
  countUp,
  stopCountUp,
  downsample,
  toBars,
  statsOf
}
