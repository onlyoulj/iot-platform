/**
 * wxapp 静态校验（零依赖）
 * 用法: node scripts/check.mjs
 *
 * 覆盖：
 * - JSON 可解析、页面四件套齐全、tabBar 图标规格
 * - 所有 JS 通过 node --check
 * - 无 uni/ESM/Vue 残留
 * - 导航目标均已在 app.json 注册
 * - WXML 标签配对、组件引用可解析、WXML 内无 JS 函数调用
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const errors = []
const warnings = []
const info = []

function rel(file) {
  return path.relative(ROOT, file).split(path.sep).join('/')
}

function readJson(file, required = true) {
  if (!fs.existsSync(file)) {
    if (required) errors.push(`缺少文件: ${rel(file)}`)
    return null
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    errors.push(`JSON 解析失败: ${rel(file)} — ${e.message}`)
    return null
  }
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    if (stat.isDirectory()) {
      if (name === 'node_modules' || name === '.git') continue
      walk(full, out)
    } else {
      out.push(full)
    }
  }
  return out
}

/* ------------------------------ 1. app.json / 页面 ------------------------------ */

const appJson = readJson(path.join(ROOT, 'app.json'))
readJson(path.join(ROOT, 'project.config.json'))
readJson(path.join(ROOT, 'sitemap.json'))
readJson(path.join(ROOT, 'package.json'))

let pages = []
if (appJson) {
  pages = Array.isArray(appJson.pages) ? appJson.pages : []
  if (!pages.length) errors.push('app.json 未配置 pages')

  for (const page of pages) {
    for (const ext of ['js', 'json', 'wxml', 'wxss']) {
      const file = path.join(ROOT, `${page}.${ext}`)
      if (!fs.existsSync(file)) errors.push(`页面文件缺失: ${page}.${ext}`)
    }
    const jsonFile = path.join(ROOT, `${page}.json`)
    if (fs.existsSync(jsonFile)) readJson(jsonFile)
  }

  const tabBar = appJson.tabBar
  if (!tabBar || !Array.isArray(tabBar.list) || tabBar.list.length < 2 || tabBar.list.length > 5) {
    errors.push('app.json tabBar.list 必须为 2-5 项')
  } else {
    for (const item of tabBar.list) {
      if (!pages.includes(item.pagePath)) errors.push(`tabBar 页面未注册: ${item.pagePath}`)
      for (const key of ['iconPath', 'selectedIconPath']) {
        const icon = path.join(ROOT, item[key] || '')
        if (!item[key] || !fs.existsSync(icon)) {
          errors.push(`tabBar 图标缺失: ${item[key] || '(空)'}`)
          continue
        }
        const stat = fs.statSync(icon)
        if (stat.size > 40 * 1024) errors.push(`tabBar 图标超过 40KB: ${item[key]}`)
        const buf = fs.readFileSync(icon)
        const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        if (buf.length < 24 || !buf.subarray(0, 8).equals(signature)) {
          errors.push(`tabBar 图标不是合法 PNG: ${item[key]}`)
          continue
        }
        const width = buf.readUInt32BE(16)
        const height = buf.readUInt32BE(20)
        if (width !== 81 || height !== 81) {
          warnings.push(`tabBar 图标建议 81x81，当前 ${width}x${height}: ${item[key]}`)
        }
      }
    }
  }

  const using = appJson.usingComponents || {}
  for (const [name, componentPath] of Object.entries(using)) {
    const base = componentPath.startsWith('/')
      ? path.join(ROOT, componentPath.slice(1))
      : path.join(ROOT, componentPath)
    for (const ext of ['js', 'json', 'wxml', 'wxss']) {
      if (!fs.existsSync(`${base}.${ext}`)) {
        errors.push(`全局组件 ${name} 缺少文件: ${rel(`${base}.${ext}`)}`)
      }
    }
    const cjson = readJson(`${base}.json`, false)
    if (cjson && cjson.component !== true) {
      errors.push(`组件 ${name} 的 json 缺少 "component": true`)
    }
  }
}

/* ------------------------------ 2. JS 语法与禁用模式 ------------------------------ */

const jsFiles = walk(ROOT).filter((f) => f.endsWith('.js'))
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' })
  if (result.status !== 0) {
    errors.push(`JS 语法错误: ${rel(file)}\n${(result.stderr || result.stdout || '').trim()}`)
  }
  const source = fs.readFileSync(file, 'utf8')
  if (/\buni\./.test(source)) errors.push(`残留 uni API: ${rel(file)}`)
  if (/import\.meta/.test(source)) errors.push(`残留 import.meta: ${rel(file)}`)
  if (/@dcloudio/.test(source)) errors.push(`残留 @dcloudio 依赖: ${rel(file)}`)
  if (/^\s*import\s+/m.test(source)) errors.push(`小程序 JS 不应使用 import 语句: ${rel(file)}`)
  if (/^\s*export\s+/m.test(source)) errors.push(`小程序 JS 不应使用 export 语句: ${rel(file)}`)
}

/* ------------------------------ 3. WXML 检查 ------------------------------ */

const wxmlFiles = walk(ROOT).filter((f) => f.endsWith('.wxml'))
const VOID_TAGS = new Set([
  'input', 'image', 'icon', 'progress', 'slider', 'switch', 'radio', 'checkbox',
  'textarea', 'import', 'include', 'wxs'
])

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length
}

function checkWxml(file) {
  let source = fs.readFileSync(file, 'utf8')
  source = source.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))

  if (/\bv-model\b|\bv-if\b|\bv-for\b|\bv-show\b|\bv-else\b|@click\b|:class=/.test(source)) {
    errors.push(`WXML 残留 Vue 语法: ${rel(file)}`)
  }

  const fnCall = /\{\{[^}]*\b(String|Number|Math|JSON|Object|Array|parseInt|parseFloat)\s*\(/.exec(source)
  if (fnCall) {
    errors.push(`WXML 中不能调用 JS 函数: ${rel(file)}:${lineOf(source, fnCall.index)}`)
  }

  const stack = []
  let i = 0
  while (i < source.length) {
    const lt = source.indexOf('<', i)
    if (lt === -1) break
    let j = lt + 1
    let closing = false
    if (source[j] === '/') {
      closing = true
      j++
    }
    if (!/[a-zA-Z]/.test(source[j] || '')) {
      i = lt + 1
      continue
    }
    const nameStart = j
    while (j < source.length && /[a-zA-Z0-9-]/.test(source[j])) j++
    const tag = source.slice(nameStart, j)
    if (!tag) {
      i = lt + 1
      continue
    }
    // 扫描到 >，跳过引号内的内容
    let quote = ''
    let selfClosing = false
    while (j < source.length) {
      const ch = source[j]
      if (quote) {
        if (ch === quote) quote = ''
        j++
        continue
      }
      if (ch === '"' || ch === "'") {
        quote = ch
        j++
        continue
      }
      if (ch === '>') {
        let k = j - 1
        while (k > lt && /\s/.test(source[k])) k--
        selfClosing = source[k] === '/'
        break
      }
      j++
    }
    const line = lineOf(source, lt)
    if (closing) {
      const top = stack.pop()
      if (!top || top.tag !== tag) {
        errors.push(`WXML 标签不配对: ${rel(file)}:${line} 关闭 </${tag}>，期望 </${top ? top.tag : '?'}>`)
        if (top) stack.push(top)
      }
    } else if (!selfClosing && !VOID_TAGS.has(tag)) {
      stack.push({ tag, line })
    }
    i = j + 1
  }
  if (stack.length) {
    const top = stack[stack.length - 1]
    errors.push(`WXML 存在未闭合标签: ${rel(file)}:${top.line} <${top.tag}>`)
  }
}

for (const file of wxmlFiles) checkWxml(file)

/* ------------------------------ 4. 事件处理函数存在性 ------------------------------ */

for (const wxml of wxmlFiles) {
  const jsFile = wxml.replace(/\.wxml$/, '.js')
  if (!fs.existsSync(jsFile)) continue
  const js = fs.readFileSync(jsFile, 'utf8')
  const source = fs.readFileSync(wxml, 'utf8')
  if (!/\bPage\s*\(/.test(js) && !/\bComponent\s*\(/.test(js)) {
    errors.push(`缺少 Page()/Component() 定义: ${rel(jsFile)}`)
  }
  const handlerRegex = /\b(?:bind|catch)(?::)?[a-zA-Z-]+="([a-zA-Z0-9_]+)"/g
  let match
  while ((match = handlerRegex.exec(source))) {
    const handler = match[1]
    const defined = new RegExp(`(?:^|[\\s,{])${handler}\\s*\\(`, 'm').test(js)
    if (!defined) {
      errors.push(`WXML 事件处理函数未定义: ${rel(wxml)} → ${handler}`)
    }
  }
}

/* ------------------------------ 5. 导航路径注册 ------------------------------ */const pageSet = new Set(pages.map((p) => `/${p}`))
const navRegex = /\/pages\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+/g
const scanFiles = walk(ROOT).filter((f) => f.endsWith('.js') || f.endsWith('.wxml'))
for (const file of scanFiles) {
  const source = fs.readFileSync(file, 'utf8')
  let match
  while ((match = navRegex.exec(source))) {
    const target = match[0]
    if (!pageSet.has(target)) {
      errors.push(`跳转目标未在 app.json 注册: ${rel(file)} → ${target}`)
    }
  }
}

/* ------------------------------ 5. 包体估算 ------------------------------ */

const IGNORED_FOR_SIZE = new Set(['scripts', 'README.md', 'package.json', 'project.config.json'])
let totalSize = 0
let fileCount = 0
for (const file of walk(ROOT)) {
  const relative = rel(file)
  const top = relative.split('/')[0]
  if (IGNORED_FOR_SIZE.has(top) || IGNORED_FOR_SIZE.has(relative)) continue
  totalSize += fs.statSync(file).size
  fileCount += 1
}
info.push(`页面 ${pages.length} 个，JS ${jsFiles.length} 个，WXML ${wxmlFiles.length} 个`)
info.push(`包体估算 ${(totalSize / 1024).toFixed(1)} KB（${fileCount} 文件，不含 scripts）`)
if (totalSize > 2 * 1024 * 1024) errors.push('主包体估算超过 2MB 限制')

/* ------------------------------ 输出 ------------------------------ */

for (const line of info) console.log(`[info] ${line}`)
for (const line of warnings) console.log(`[warn] ${line}`)
for (const line of errors) console.log(`[error] ${line}`)

if (errors.length) {
  console.log(`\n❌ 校验失败：${errors.length} 个错误，${warnings.length} 个警告`)
  process.exit(1)
}
console.log(`\n✅ 校验通过：0 个错误，${warnings.length} 个警告`)
