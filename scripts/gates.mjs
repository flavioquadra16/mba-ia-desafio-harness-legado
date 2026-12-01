import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const lines = []

function add(rule, file, extra = '') {
  const rel = file.split(path.sep).join('/')
  lines.push(extra ? `${rule} ${rel} ${extra}` : `${rule} ${rel}`)
}

function run(cmd, args, cwd = root) {
  const command = cmd === 'npx' && process.platform === 'win32' ? 'npx.cmd' : cmd
  return spawnSync(command, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' })
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, acc)
    else if (/\.(ts|tsx)$/.test(entry.name)) acc.push(full)
  }
  return acc
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function importSpecifiers(source) {
  const code = stripComments(source)
  const specs = []
  const fromRe = /(?:import|export)\s+(?:type\s+)?[\s\S]*?\sfrom\s+['"]([^'"]+)['"]/g
  const sideRe = /import\s+['"]([^'"]+)['"]/g
  const dynRe = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  for (const re of [fromRe, sideRe, dynRe]) {
    let match
    while ((match = re.exec(code))) specs.push(match[1])
  }
  return specs
}

function rel(file) {
  return path.relative(root, file).split(path.sep).join('/')
}

function under(file, folder) {
  const r = rel(file)
  return r === folder || r.startsWith(`${folder}/`)
}

function scanImports() {
  const apiFiles = walk(path.join(root, 'api', 'src'))
  const webFiles = walk(path.join(root, 'web', 'src'))

  for (const file of apiFiles) {
    const specs = importSpecifiers(fs.readFileSync(file, 'utf8'))
    if (under(file, 'api/src/http')) {
      for (const spec of specs) {
        if (spec === '@prisma/client' || spec.startsWith('@prisma/client/') || spec.includes('/repositories/') || spec.endsWith('/repositories')) {
          add('G4', rel(file))
          break
        }
      }
    }
    if (under(file, 'api/src/services')) {
      for (const spec of specs) {
        if (spec === 'express' || spec.startsWith('express/') || spec === 'multer' || spec.startsWith('multer/') || spec.includes('/http/') || spec.endsWith('/http')) {
          add('G6', rel(file))
          break
        }
      }
    }
    if (!under(file, 'api/src/integrations')) {
      for (const spec of specs) {
        if (spec === 'openai' || spec.startsWith('openai/')) {
          add('G7', rel(file))
          break
        }
      }
    }
  }

  for (const file of webFiles) {
    const specs = importSpecifiers(fs.readFileSync(file, 'utf8'))
    for (const spec of specs) {
      if (!spec.startsWith('.')) {
        if (spec === 'api' || spec.startsWith('api/')) add('G8', rel(file))
        continue
      }
      const resolved = path.resolve(path.dirname(file), spec)
      const resolvedRel = path.relative(root, resolved).split(path.sep).join('/')
      if (resolvedRel === 'api' || resolvedRel.startsWith('api/')) add('G8', rel(file))
    }
  }
}

function scanEnv() {
  const envRe = /\bprocess\.env\b/
  for (const file of walk(path.join(root, 'api', 'src'))) {
    if (under(file, 'api/src/config')) continue
    if (envRe.test(stripComments(fs.readFileSync(file, 'utf8')))) add('G5', rel(file))
  }
  const metaRe = /\bimport\.meta\.env\b/
  for (const file of walk(path.join(root, 'web', 'src'))) {
    if (under(file, 'web/src/config')) continue
    if (metaRe.test(stripComments(fs.readFileSync(file, 'utf8')))) add('G5', rel(file))
  }
}

function scanCycles(base) {
  const files = walk(base)
  const byKey = new Map()
  for (const file of files) byKey.set(path.resolve(file), file)
  const graph = new Map()
  function resolveImport(fromFile, spec) {
    if (!spec.startsWith('.')) return null
    const abs = path.resolve(path.dirname(fromFile), spec)
    const candidates = [abs, `${abs}.ts`, `${abs}.tsx`, path.join(abs, 'index.ts'), path.join(abs, 'index.tsx')]
    return candidates.find((candidate) => byKey.has(path.resolve(candidate))) || null
  }
  for (const file of files) {
    const deps = []
    for (const spec of importSpecifiers(fs.readFileSync(file, 'utf8'))) {
      const target = resolveImport(file, spec)
      if (target) deps.push(path.resolve(target))
    }
    graph.set(path.resolve(file), deps)
  }
  const state = new Map()
  const stack = []
  const reported = new Set()
  function visit(node) {
    state.set(node, 'visiting')
    stack.push(node)
    for (const next of graph.get(node) || []) {
      const mark = state.get(next)
      if (mark === 'visiting') {
        const cycle = stack.slice(stack.indexOf(next))
        for (const item of cycle) {
          if (!reported.has(item)) {
            reported.add(item)
            add('G9', rel(item))
          }
        }
      } else if (!mark) visit(next)
    }
    stack.pop()
    state.set(node, 'done')
  }
  for (const node of graph.keys()) if (!state.has(node)) visit(node)
}

function scanTextRules() {
  const consoleRe = /\bconsole\.log\s*\(/
  for (const folder of ['api/src/http', 'api/src/services']) {
    for (const file of walk(path.join(root, folder))) {
      if (consoleRe.test(stripComments(fs.readFileSync(file, 'utf8')))) add('G11', rel(file))
    }
  }
  const fixedRe = /http:\/\/localhost:(?:4000|5173)\b/
  for (const folder of ['api/src', 'web/src']) {
    for (const file of walk(path.join(root, folder))) {
      if (under(file, 'api/src/config') || under(file, 'web/src/config')) continue
      if (fixedRe.test(stripComments(fs.readFileSync(file, 'utf8')))) add('G12', rel(file))
    }
  }
}

function tsc(project, prefix) {
  const result = run('npx', ['tsc', '--noEmit', '--pretty', 'false', '-p', project])
  const output = `${result.stdout || ''}\n${result.stderr || ''}`
  const seen = new Set()
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^(.+?)\(\d+,\d+\): error TS/)
    if (!match) continue
    const file = match[1].replace(/\\/g, '/')
    const full = file.startsWith(`${prefix}/`) ? file : `${prefix}/${file.replace(/^\.\//, '')}`
    if (!seen.has(full)) {
      seen.add(full)
      add('G1', full)
    }
  }
  if (result.status !== 0 && seen.size === 0) add('G1', `${prefix}/tsconfig.json`)
}

function eslint() {
  const result = run('npx', ['eslint', 'api', 'web', '-f', 'json', '--max-warnings', '0'])
  let reports = []
  try {
    reports = JSON.parse(result.stdout || '[]')
  } catch {
    if (result.status !== 0) add('G2', 'eslint.config.js')
    return
  }
  for (const report of reports) {
    if ((report.errorCount || 0) + (report.warningCount || 0) > 0) {
      add('G2', path.relative(root, report.filePath))
    }
  }
  if (result.status !== 0 && !reports.some((report) => (report.errorCount || 0) + (report.warningCount || 0) > 0)) {
    add('G2', 'eslint.config.js')
  }
}

function unitTests() {
  const result = run('npx', ['vitest', 'run', '--reporter=verbose'], path.join(root, 'api'))
  const output = `${result.stdout || ''}\n${result.stderr || ''}`
  const seen = new Set()
  const re = /((?:src|api\/src)\/[^\s)]+?\.test\.tsx?)/g
  if (result.status !== 0) {
    let match
    while ((match = re.exec(output))) {
      let file = match[1].replace(/\\/g, '/')
      if (file.startsWith('src/')) file = `api/${file}`
      if (!seen.has(file) && /FAIL|failed|×|AssertionError|expected/i.test(output)) {
        seen.add(file)
        add('G3', file)
      }
    }
    if (seen.size === 0) {
      const failFile = output.match(/FAIL\s+(\S+\.test\.tsx?)/)
      if (failFile) add('G3', failFile[1].startsWith('src/') ? `api/${failFile[1]}` : failFile[1])
      else add('G3', 'api/src')
    }
  }
}

function knip() {
  const result = run('npx', ['knip', '--reporter', 'json', '--no-progress', '--no-config-hints'])
  const raw = result.stdout || ''
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    if (result.status !== 0) add('G10', 'knip.json')
    return
  }
  const seen = new Set()
  function note(file, extra = '') {
    if (!file) return
    const normalized = file.replace(/\\/g, '/')
    const key = `${normalized}:${extra}`
    if (!normalized.startsWith('api/') && !normalized.startsWith('web/')) return
    if (seen.has(key)) return
    seen.add(key)
    add('G10', normalized, extra)
  }
  function visit(value, file) {
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string') {
          if (/\.(ts|tsx|json)$/.test(item) || item.includes('/')) note(file && !item.includes('/') ? file : item)
        } else visit(item, file)
      }
      return
    }
    const nextFile = typeof value.file === 'string' ? value.file : file
    for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'unlisted', 'binaries']) {
      const items = value[key]
      if (!Array.isArray(items)) continue
      for (const item of items) {
        const name = typeof item === 'string' ? item : item && item.name
        if (name) note(nextFile && nextFile.endsWith('package.json') ? nextFile : 'api/package.json', name)
      }
    }
    for (const key of ['exports', 'types', 'nsExports', 'nsTypes', 'duplicates', 'enumMembers']) {
      const items = value[key]
      if (Array.isArray(items) && items.length > 0 && nextFile) note(nextFile)
    }
    if (typeof value.file === 'string' && (value.files || value.binary)) note(value.file)
    for (const child of Object.values(value)) {
      if (child && typeof child === 'object') visit(child, nextFile)
    }
  }
  visit(data, '')
}

scanImports()
scanEnv()
scanCycles(path.join(root, 'api', 'src'))
scanCycles(path.join(root, 'web', 'src'))
scanTextRules()
tsc('api/tsconfig.json', 'api')
tsc('web/tsconfig.json', 'web')
eslint()
unitTests()
knip()

const unique = [...new Set(lines)]
if (unique.length === 0) {
  process.exit(0)
}
process.stdout.write(`${unique.join('\n')}\n`)
process.exit(1)
