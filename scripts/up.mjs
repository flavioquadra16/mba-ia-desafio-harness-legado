import { spawn, spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
function fileUrl(url) {
  const parsed = new URL(url)
  let pathname = decodeURIComponent(parsed.pathname)
  if (process.platform === 'win32' && /^\/[A-Za-z]:/.test(pathname)) pathname = pathname.slice(1)
  return pathname
}

const root = path.resolve(path.dirname(fileUrl(import.meta.url)), '..')
const stateDir = path.join(root, '.balcao')
const stateFile = path.join(stateDir, 'instance.env')
const uploadDir = path.join(stateDir, 'uploads')

function writeState(state) {
  const lines = Object.entries(state).map(([key, value]) => `${key}=${value}`)
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(stateFile, `${lines.join('\n')}\n`)
}

function readState() {
  if (!fs.existsSync(stateFile)) return null
  const state = {}
  for (const line of fs.readFileSync(stateFile, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index === -1) continue
    state[line.slice(0, index)] = line.slice(index + 1)
  }
  return state
}

function quote(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

function writeEnvFile(file, entries) {
  const body = Object.entries(entries)
    .map(([key, value]) => `${key}=${quote(value)}`)
    .join('\n')
  fs.writeFileSync(file, `${body}\n`)
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} falhou (${result.status})`)
  }
}

function npmCi(dir) {
  if (fs.existsSync(path.join(dir, 'node_modules'))) return
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  run(npmCmd, ['ci'], { cwd: dir })
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolve(port))
    })
    server.on('error', reject)
  })
}

function alive(pid) {
  if (!pid) return false
  try {
    process.kill(Number(pid), 0)
    return true
  } catch {
    return false
  }
}

async function responds(url) {
  try {
    const response = await fetch(url)
    return response.ok
  } catch {
    return false
  }
}

function start(command, args, cwd, logName) {
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true })
  const log = fs.openSync(path.join(stateDir, 'logs', logName), 'a')
  const child = spawn(command, args, {
    cwd,
    detached: true,
    stdio: ['ignore', log, log],
    env: process.env,
  })
  child.unref()
  return String(child.pid)
}

async function waitFor(url, label) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await responds(url)) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${label} não respondeu em ${url}. Veja .balcao/logs.`)
}

function print(state) {
  console.log(`API: http://localhost:${state.API_PORT}`)
  console.log(`Front: http://localhost:${state.WEB_PORT}`)
  console.log(`Banco: ${state.DATABASE_URL}`)
  console.log(`Anexos: ${state.UPLOAD_DIR}`)
}

async function main() {
  npmCi(root)
  npmCi(path.join(root, 'api'))
  npmCi(path.join(root, 'web'))

  let state = readState()
  if (!state) {
    const digest = crypto.createHash('sha256').update(root).digest('hex').slice(0, 8)
    const apiPort = await freePort()
    const webPort = await freePort()
    const pgPort = await freePort()
    state = {
      API_PORT: String(apiPort),
      WEB_PORT: String(webPort),
      PG_PORT: String(pgPort),
      COMPOSE_PROJECT: `balcao${digest}`,
      DATABASE_URL: `postgresql://balcao:balcao@localhost:${pgPort}/balcao`,
      UPLOAD_DIR: uploadDir,
    }
  }

  fs.mkdirSync(uploadDir, { recursive: true })
  const apiEnv = {
    DATABASE_URL: state.DATABASE_URL,
    JWT_SECRET: 'dev-secret',
    AI_MODE: 'fake',
    OPENAI_API_KEY: '',
    UPLOAD_DIR: state.UPLOAD_DIR,
    PORT: state.API_PORT,
    WEB_ORIGIN: `http://localhost:${state.WEB_PORT}`,
    TRIAGE_INTERVAL_MS: '2000',
  }
  writeEnvFile(path.join(root, 'api', '.env'), apiEnv)
  writeEnvFile(path.join(root, 'web', '.env.local'), {
    VITE_API_URL: `http://localhost:${state.API_PORT}`,
  })
  Object.assign(process.env, apiEnv)

  run('docker', ['compose', '-p', state.COMPOSE_PROJECT, 'up', '-d'], {
    cwd: root,
    env: { ...process.env, BALCAO_PG_PORT: state.PG_PORT },
  })

  const apiDir = path.join(root, 'api')
  const prisma = path.join(apiDir, 'node_modules', 'prisma', 'build', 'index.js')
  const tsx = path.join(apiDir, 'node_modules', 'tsx', 'dist', 'cli.mjs')
  const clientReady = fs.existsSync(path.join(apiDir, 'node_modules', '.prisma', 'client'))
  if (!clientReady) run(process.execPath, [prisma, 'generate'], { cwd: apiDir, env: process.env })
  run(process.execPath, [prisma, 'migrate', 'deploy'], { cwd: apiDir, env: process.env })
  run(process.execPath, [tsx, 'prisma/seed.ts'], { cwd: apiDir, env: process.env })

  const apiUrl = `http://localhost:${state.API_PORT}/api/health`
  const webUrl = `http://localhost:${state.WEB_PORT}`
  if (!(await responds(apiUrl)) || !alive(state.API_PID)) {
    state.API_PID = start(process.execPath, [tsx, 'src/main.ts'], apiDir, 'api.log')
  }
  if (!alive(state.WORKER_PID)) {
    state.WORKER_PID = start(process.execPath, [tsx, 'src/jobs/triage-worker.ts'], apiDir, 'worker.log')
  }
  if (!(await responds(webUrl)) || !alive(state.WEB_PID)) {
    const vite = path.join(root, 'web', 'node_modules', 'vite', 'bin', 'vite.js')
    state.WEB_PID = start(
      process.execPath,
      [vite, '--port', state.WEB_PORT, '--strictPort', '--host', 'localhost'],
      path.join(root, 'web'),
      'web.log',
    )
  }

  writeState(state)
  await waitFor(apiUrl, 'API')
  await waitFor(webUrl, 'Front')
  run('git', ['config', 'core.hooksPath', 'scripts/githooks'], { cwd: root })
  print(state)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
