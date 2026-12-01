import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

function fileUrl(url) {
  const parsed = new URL(url)
  let pathname = decodeURIComponent(parsed.pathname)
  if (process.platform === 'win32' && /^\/[A-Za-z]:/.test(pathname)) pathname = pathname.slice(1)
  return pathname
}

const root = path.resolve(path.dirname(fileUrl(import.meta.url)), '..')
const stateFile = path.join(root, '.balcao', 'instance.env')

function readState() {
  if (!fs.existsSync(stateFile)) return null
  const state = {}
  for (const line of fs.readFileSync(stateFile, 'utf8').split(/\r?\n/)) {
    if (!line || !line.includes('=')) continue
    const index = line.indexOf('=')
    state[line.slice(0, index)] = line.slice(index + 1)
  }
  return state
}

function stop(pid) {
  if (!pid) return
  try {
    process.kill(Number(pid))
  } catch {
    // já encerrou
  }
}

const state = readState()
if (!state) {
  console.log('Nenhuma cópia no ar.')
  process.exit(0)
}

stop(state.WEB_PID)
stop(state.WORKER_PID)
stop(state.API_PID)

if (state.COMPOSE_PROJECT) {
  const result = spawnSync('docker', ['compose', '-p', state.COMPOSE_PROJECT, 'down'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, BALCAO_PG_PORT: state.PG_PORT || '5432' },
  })
  if (result.status !== 0) process.exit(result.status || 1)
}

console.log(`Cópia derrubada (API ${state.API_PORT}, front ${state.WEB_PORT}).`)
