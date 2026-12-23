/**
 * dsh-quota-lite — Host plugin
 *
 * Minimal read-only quota fetcher for:
 * - DeepSeek (API balance via DSH credentials store / env)
 * - OpenCode Go (5h / weekly / monthly windows via DSH credentials store / env)
 * - Google Antigravity (auto-discovers accounts from ~/.dsh/agy-accounts/pool.json
 *   and runs unmodified official `agy --output-format json --print /usage`)
 *
 * Exposes `/api/dsh/quota-lite` through `ctx.connection.fetch.register` so it
 * inherits DSH's native session auth on loopback, LAN, and trusted reverse proxies.
 */
import { spawn } from 'node:child_process'
import { accessSync, constants, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'

export const name = 'quota-lite'
export const inject = ['connection', 'credentials']

const ROUTE = '/api/dsh/quota-lite'
const MAX_STDOUT_BYTES = 512 * 1024
const AGY_TIMEOUT_MS = 45_000
const HTTP_TIMEOUT_MS = 10_000
const MIN_FORCE_INTERVAL_MS = 5_000

const DEFAULT_DEEPSEEK_URL = 'https://platform.deepseek.com/usage'

const DEFAULT_SETTINGS = Object.freeze({
  providers: {
    deepseek: true,
    opencodeGo: true,
    agy: true,
  },
  refreshMinutes: 5,
  lowThresholdPercent: 15,
  showPlanTier: true,
  showResetTime: true,
  deepseekUrl: DEFAULT_DEEPSEEK_URL,
})

const IS_WIN = process.platform === 'win32'

const FORWARD_ENV_KEYS = [
  'PATH',
  'HOME',
  'USER',
  'LANG',
  'LC_ALL',
  'TMPDIR',
  'TEMP',
  'TMP',
  'XDG_CONFIG_HOME',
  'XDG_DATA_HOME',
  'XDG_RUNTIME_DIR',
  'DBUS_SESSION_BUS_ADDRESS',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'all_proxy',
  'no_proxy',
  // Windows essentials
  'SYSTEMROOT',
  'WINDIR',
  'COMSPEC',
  'PATHEXT',
  'SYSTEMDRIVE',
  'USERNAME',
  'USERDOMAIN',
  'USERPROFILE',
  'HOMEDRIVE',
  'HOMEPATH',
  'APPDATA',
  'LOCALAPPDATA',
  'PROGRAMDATA',
  'PROGRAMFILES',
  'PROGRAMFILES(X86)',
  'COMMONPROGRAMFILES',
  'COMMONPROGRAMFILES(X86)',
  'COMMONPROGRAMW6432',
  'PROGRAMW6432',
  'OS',
  'COMPUTERNAME',
  'ALLUSERSPROFILE',
  'PUBLIC',
  'LOGONSERVER',
  'SESSIONNAME',
  'USERDOMAIN_ROAMINGPROFILE',
  'DRIVERDATA',
  'PROCESSOR_ARCHITECTURE',
  'NUMBER_OF_PROCESSORS',
  'DSH_HOME',
  'DSH_STATE_DIR',
  'AGY_CLI_DISABLE_AUTO_UPDATE',
  'AGY_CLI_INTERACTIVE_HEADLESS',
  'AGY_CLI_NONINTERACTIVE_HEADLESS',
  'BROWSER',
  'CI',
]

const FORWARD_ENV_KEYS_UPPER = new Set(FORWARD_ENV_KEYS.map((k) => k.toUpperCase()))
const ISOLATED_SKIP_ENV_UPPER = new Set([
  'DBUS_SESSION_BUS_ADDRESS',
  'XDG_RUNTIME_DIR',
  'XDG_CONFIG_HOME',
  'XDG_DATA_HOME',
])

function getEnvValue(name) {
  if (process.env[name] !== undefined) return process.env[name]
  if (!IS_WIN) return undefined
  const upper = name.toUpperCase()
  for (const [k, v] of Object.entries(process.env)) {
    if (k.toUpperCase() === upper) return v
  }
  return undefined
}

function deleteEnvKey(env, name) {
  if (!IS_WIN) {
    delete env[name]
    return
  }
  const upper = name.toUpperCase()
  for (const k of Object.keys(env)) {
    if (k.toUpperCase() === upper) delete env[k]
  }
}

function stripOuterQuotes(raw) {
  const s = String(raw || '').trim()
  return s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1).trim() : s
}

function getDshHome() {
  return process.env.DSH_HOME || process.env.DSH_STATE_DIR || join(homedir(), '.dsh')
}

function getSettingsPath() {
  return join(getDshHome(), 'quota-lite.json')
}

function sanitizeHttpUrl(raw, fallback) {
  if (typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback
  try {
    const u = new URL(trimmed)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : fallback
  } catch {
    return fallback
  }
}

function normalizeSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  const prov = input.providers && typeof input.providers === 'object' ? input.providers : {}
  const refreshRaw = Number(input.refreshMinutes)
  const refreshMinutes = Number.isFinite(refreshRaw)
    ? Math.min(60, Math.max(1, Math.round(refreshRaw)))
    : DEFAULT_SETTINGS.refreshMinutes
  const lowRaw = Number(input.lowThresholdPercent)
  const lowThresholdPercent = Number.isFinite(lowRaw)
    ? Math.min(50, Math.max(5, Math.round(lowRaw)))
    : DEFAULT_SETTINGS.lowThresholdPercent
  return {
    providers: {
      deepseek: prov.deepseek !== false,
      opencodeGo: prov.opencodeGo !== false,
      agy: prov.agy !== false,
    },
    refreshMinutes,
    lowThresholdPercent,
    showPlanTier: input.showPlanTier !== false,
    showResetTime: input.showResetTime !== false,
    deepseekUrl: sanitizeHttpUrl(input.deepseekUrl, DEFAULT_DEEPSEEK_URL),
  }
}

function loadSettings() {
  try {
    const file = getSettingsPath()
    if (!existsSync(file)) return normalizeSettings(DEFAULT_SETTINGS)
    return normalizeSettings(JSON.parse(readFileSync(file, 'utf8')))
  } catch {
    return normalizeSettings(DEFAULT_SETTINGS)
  }
}

function saveSettings(next) {
  const settings = normalizeSettings(next)
  const dir = getDshHome()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const file = getSettingsPath()
  const tmp = `${file}.tmp.${process.pid}.${Date.now()}`
  writeFileSync(tmp, JSON.stringify(settings, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
  return settings
}

function parseFinite(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function normalizeResetAt(value) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value <= 0) return null
    const d = new Date(value < 1e11 ? value * 1000 : value)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  if (typeof value === 'string') {
    const num = parseFinite(value)
    if (num !== null) return normalizeResetAt(num)
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  return null
}

function maskEmail(email) {
  if (typeof email !== 'string' || !email.includes('@')) return ''
  const [local, domain] = email.split('@')
  if (!local || !domain) return ''
  return `${local[0]}***@${domain}`
}

function friendlyAgyLabel(rawLabel, id, index) {
  const s = String(rawLabel || '').trim()
  if (/^primary account\b/i.test(s)) return '主账号'
  const backupMatch = s.match(/^backup google account\s*(\d+)?$/i)
  if (backupMatch) return `备用账号 ${backupMatch[1] || index}`
  if (s) return s
  return id === 'acc_primary' ? '主账号' : `账号 ${index}`
}

async function resolveCredential(ctx, refName) {
  try {
    const cred = ctx.credentials
    if (cred && typeof cred.resolve === 'function') {
      const hit = await cred.resolve(refName)
      if (hit && typeof hit.value === 'string' && hit.value.trim()) {
        return hit.value.trim()
      }
    }
  } catch {}
  const envVal = process.env[refName]
  return typeof envVal === 'string' && envVal.trim() ? envVal.trim() : ''
}

async function fetchJsonWithTimeout(url, headers, timeoutMs = HTTP_TIMEOUT_MS) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal })
    const text = await res.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch {}
    return { ok: res.ok, status: res.status, data, text }
  } finally {
    clearTimeout(timer)
  }
}

async function fetchDeepSeek(ctx) {
  let apiKey = await resolveCredential(ctx, 'DEEPSEEK_API_KEY')
  apiKey = apiKey.replace(/^Bearer\s+/i, '').trim()
  if (!apiKey) {
    return {
      status: 'missing',
      message: '未配置 DEEPSEEK_API_KEY',
      balances: [],
    }
  }
  try {
    const res = await fetchJsonWithTimeout('https://api.deepseek.com/user/balance', {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
      'User-Agent': 'dsh-quota-lite/0.1.0',
    })
    if (!res.ok) {
      const msg = res.status === 401 ? 'API Key 无效 (401)'
        : res.status === 429 ? '请求限流 (429)'
          : `HTTP ${res.status}`
      return { status: 'error', message: msg, balances: [] }
    }
    const infos = Array.isArray(res.data?.balance_infos) ? res.data.balance_infos : []
    const balances = []
    for (const info of infos) {
      const total = parseFinite(info?.total_balance)
      if (total === null) continue
      balances.push({
        currency: String(info?.currency || 'CNY').toUpperCase(),
        total,
        toppedUp: parseFinite(info?.topped_up_balance),
        granted: parseFinite(info?.granted_balance),
      })
    }
    if (balances.length === 0) {
      return { status: 'error', message: '余额字段缺失', balances: [] }
    }
    const primary = balances.find((b) => b.currency === 'CNY') || balances[0]
    return {
      status: 'ok',
      primary,
      balances,
    }
  } catch (err) {
    return {
      status: 'error',
      message: err?.name === 'AbortError' ? '请求超时' : String(err?.message || err),
      balances: [],
    }
  }
}

async function fetchOpenCodeGo(ctx) {
  let apiKey = (await resolveCredential(ctx, 'OPENCODE_GO_API_KEY'))
    || (await resolveCredential(ctx, 'OPENCODE_API_KEY'))
  apiKey = apiKey.replace(/^Bearer\s+/i, '').trim()
  if (!apiKey) {
    return {
      status: 'missing',
      message: '填入 OPENCODE_GO_API_KEY 后自动显示',
      windows: [],
    }
  }
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    'User-Agent': 'dsh-quota-lite/0.1.0',
  }
  try {
    let res = await fetchJsonWithTimeout('https://opencode.ai/inference/go/v1/usage', headers)
    if (res.status === 404) {
      res = await fetchJsonWithTimeout('https://opencode.ai/zen/go/v1/usage', headers)
    }
    if (!res.ok) {
      const msg = res.status === 401 ? 'API Key 无效 (401)'
        : res.status === 429 ? '请求限流 (429)'
          : `HTTP ${res.status}`
      return { status: 'error', message: msg, windows: [] }
    }
    const usage = res.data?.usage && typeof res.data.usage === 'object' ? res.data.usage : null
    if (!usage) {
      return { status: 'error', message: '返回缺少 usage 字段', windows: [] }
    }
    const specs = [
      ['rolling', '5h'],
      ['weekly', '周'],
      ['monthly', '月'],
    ]
    const windows = []
    for (const [key, label] of specs) {
      const win = usage[key]
      if (!win || typeof win !== 'object') continue
      const usedRaw = parseFinite(win.percent)
      if (usedRaw === null) continue
      const usedPercent = clampPercent(usedRaw)
      windows.push({
        id: key,
        label,
        usedPercent,
        remainingPercent: 100 - usedPercent,
        resetAt: normalizeResetAt(win.resetsAt),
      })
    }
    if (windows.length === 0) {
      return { status: 'error', message: '未返回可用额度窗口', windows: [] }
    }
    return { status: 'ok', windows }
  } catch (err) {
    return {
      status: 'error',
      message: err?.name === 'AbortError' ? '请求超时' : String(err?.message || err),
      windows: [],
    }
  }
}

function isExecutableFile(filePath) {
  try {
    const st = statSync(filePath)
    if (!st.isFile()) return false
    accessSync(filePath, IS_WIN ? constants.F_OK : constants.X_OK)
    return true
  } catch {
    return false
  }
}

function resolveAgyBinary() {
  const candidates = []
  const override = stripOuterQuotes(getEnvValue('AGY_CLI_BIN'))
  if (override) candidates.push(override)
  const pathVal = getEnvValue('PATH') || ''
  const binNames = IS_WIN ? ['agy.exe', 'agy.cmd', 'agy.bat', 'agy'] : ['agy']
  for (const dir of pathVal.split(delimiter)) {
    const clean = stripOuterQuotes(dir)
    if (clean && isAbsolute(clean)) {
      for (const name of binNames) candidates.push(join(clean, name))
    }
  }
  const home = homedir()
  if (IS_WIN) {
    const localAppData = getEnvValue('LOCALAPPDATA') || ''
    const appData = getEnvValue('APPDATA') || ''
    if (localAppData) {
      candidates.push(
        join(localAppData, 'agy', 'bin', 'agy.exe'),
        join(localAppData, 'agy', 'bin', 'agy.cmd'),
        join(localAppData, 'agy', 'bin', 'agy.bat'),
        join(localAppData, 'agy', 'agy.exe'),
        join(localAppData, 'Programs', 'agy', 'agy.exe'),
        join(localAppData, 'Programs', 'agy', 'bin', 'agy.exe'),
        join(localAppData, 'Microsoft', 'WinGet', 'Links', 'agy.exe'),
        join(localAppData, 'pnpm', 'agy.exe'),
        join(localAppData, 'pnpm', 'agy.cmd'),
      )
    }
    if (appData) {
      candidates.push(join(appData, 'npm', 'agy.cmd'))
    }
    candidates.push(
      join(home, '.local', 'bin', 'agy.exe'),
      join(home, 'bin', 'agy.exe'),
    )
  } else {
    candidates.push(
      join(home, '.local', 'bin', 'agy'),
      join(home, 'bin', 'agy'),
      '/usr/local/bin/agy',
      '/opt/homebrew/bin/agy',
    )
  }
  for (const c of [...new Set(candidates)]) {
    if (isExecutableFile(c)) return c
  }
  return null
}

function loadAgyAccounts() {
  const poolPath = join(getDshHome(), 'agy-accounts', 'pool.json')
  try {
    if (existsSync(poolPath)) {
      const pool = JSON.parse(readFileSync(poolPath, 'utf8'))
      const rawAccounts = Array.isArray(pool.accounts) ? pool.accounts : []
      const activeGemini = pool.activeAccountIds?.google || pool.activeAccountIds?.gemini || pool.lastActiveAccountId || pool.primaryAccountId || ''
      const enabled = rawAccounts.filter((a) => a && a.enabled !== false)
      if (enabled.length > 0) {
        return enabled.map((a, idx) => {
          const isolatedDir = !a.systemHome && typeof (a.dir || a.homeDir) === 'string'
            ? (a.dir || a.homeDir).trim()
            : ''
          return {
            id: String(a.id || `acc_${idx + 1}`),
            name: friendlyAgyLabel(a.alias || a.label || a.name, a.id, idx + 1),
            email: maskEmail(a.email),
            planTier: typeof a.planTier === 'string' ? a.planTier.trim().toLowerCase() : '',
            homeDir: isolatedDir,
            isActive: a.id === activeGemini,
            proxy: typeof a.proxy === 'string' && a.proxy.trim() ? a.proxy.trim() : '',
          }
        })
      }
    }
  } catch {}
  return [{
    id: 'acc_primary',
    name: '主账号',
    email: '',
    homeDir: '',
    isActive: true,
    proxy: '',
  }]
}

function parseAgyUsageJson(stdout) {
  const lines = stdout.trim().split(/\r?\n/)
  let parsed = null
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim()
    if (!line.startsWith('{')) continue
    try {
      const obj = JSON.parse(line)
      if (obj && typeof obj === 'object') {
        parsed = obj
        break
      }
    } catch {}
  }
  if (!parsed) throw new Error('agy 输出无法解析')
  if (parsed.status && parsed.status !== 'SUCCESS') {
    throw new Error(`agy 返回状态: ${parsed.status}`)
  }
  const rawGroups = Array.isArray(parsed.command?.data?.groups) ? parsed.command.data.groups : []
  const groups = []
  for (const g of rawGroups) {
    const rawName = String(g?.name || '')
    const label = /claude|gpt/i.test(rawName) ? 'Claude/GPT'
      : /gemini/i.test(rawName) ? 'Gemini'
        : rawName || 'Models'
    const rawBuckets = Array.isArray(g?.buckets) ? g.buckets : []
    const windows = []
    for (const b of rawBuckets) {
      const frac = parseFinite(b?.remaining_fraction)
      if (frac === null) continue
      const remainingPercent = clampPercent(frac * 100)
      const winType = String(b?.window || '').toLowerCase()
      const shortLabel = winType === 'weekly' || /week/i.test(b?.id || '') ? '周'
        : winType === '5h' || /5h/i.test(b?.id || '') ? '5h'
          : String(b?.name || winType || '额度')
      windows.push({
        id: String(b?.id || shortLabel),
        label: shortLabel,
        remainingPercent,
        usedPercent: 100 - remainingPercent,
        resetAt: normalizeResetAt(b?.reset_time),
      })
    }
    // Sort: 5h first or weekly first? Match screenshot order: 周 then 5h
    windows.sort((a, b) => {
      const rank = (w) => w.label === '周' ? 0 : w.label === '5h' ? 1 : 2
      return rank(a) - rank(b)
    })
    if (windows.length > 0) {
      groups.push({ id: rawName || label, label, windows })
    }
  }
  return groups
}

function runAgyForAccount(cliPath, account) {
  return new Promise((resolve) => {
    const env = {}
    if (IS_WIN) {
      for (const [k, v] of Object.entries(process.env)) {
        if (v === undefined) continue
        const upper = k.toUpperCase()
        if (!FORWARD_ENV_KEYS_UPPER.has(upper)) continue
        if (account.homeDir && ISOLATED_SKIP_ENV_UPPER.has(upper)) continue
        env[k] = v
      }
      // Ensure TEMP/TMP point to an existing directory on Windows
      const rawTemp = env.TEMP || env.TMP || getEnvValue('TEMP') || getEnvValue('TMP') || ''
      if (!rawTemp || !existsSync(rawTemp)) {
        const localAppData = getEnvValue('LOCALAPPDATA') || ''
        const fallbackTemp = (localAppData && existsSync(join(localAppData, 'Temp')))
          ? join(localAppData, 'Temp')
          : tmpdir()
        deleteEnvKey(env, 'TEMP')
        deleteEnvKey(env, 'TMP')
        env.TEMP = fallbackTemp
        env.TMP = fallbackTemp
      }
    } else {
      for (const k of FORWARD_ENV_KEYS) {
        if (account.homeDir && ISOLATED_SKIP_ENV_UPPER.has(k.toUpperCase())) {
          continue
        }
        if (process.env[k] !== undefined) env[k] = process.env[k]
      }
    }
    // Non-interactive headless flags (match dsh-agy-link to prevent update/browser hangs)
    if (env.AGY_CLI_DISABLE_AUTO_UPDATE === undefined) env.AGY_CLI_DISABLE_AUTO_UPDATE = '1'
    if (env.AGY_CLI_INTERACTIVE_HEADLESS === undefined) env.AGY_CLI_INTERACTIVE_HEADLESS = '1'
    if (env.AGY_CLI_NONINTERACTIVE_HEADLESS === undefined) env.AGY_CLI_NONINTERACTIVE_HEADLESS = '1'
    if (env.BROWSER === undefined) env.BROWSER = 'none'
    if (env.CI === undefined) env.CI = '1'

    if (account.homeDir) {
      deleteEnvKey(env, 'HOME')
      env.HOME = account.homeDir
      if (IS_WIN) {
        const geminiDir = join(account.homeDir, '.gemini')
        deleteEnvKey(env, 'USERPROFILE')
        deleteEnvKey(env, 'HOMEDRIVE')
        deleteEnvKey(env, 'HOMEPATH')
        env.USERPROFILE = account.homeDir
        const driveMatch = account.homeDir.match(/^([A-Za-z]:)(.*)$/)
        if (driveMatch) {
          env.HOMEDRIVE = driveMatch[1]
          env.HOMEPATH = driveMatch[2] || '\\'
        }
        env.GEMINI_CLI_HOME = geminiDir
        env.ANTIGRAVITY_GEMINI_DIR = geminiDir
        env.ANTIGRAVITY_APP_DATA_DIR = join(geminiDir, 'antigravity-cli')
        env.DSH_STATE_DIR = getDshHome()
        env.SSH_CONNECTION = '127.0.0.1 0 127.0.0.1 0'
      }
    }
    if (account.proxy) {
      for (const pk of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']) {
        deleteEnvKey(env, pk)
        env[pk] = account.proxy
      }
      if (!IS_WIN) {
        env.http_proxy = account.proxy
        env.https_proxy = account.proxy
        env.all_proxy = account.proxy
      }
    }

    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }

    const args = ['--output-format', 'json', '--print', '/usage']
    const isWinCmd = IS_WIN && /\.(cmd|bat)$/i.test(cliPath)
    const cwd = (account.homeDir && existsSync(account.homeDir)) ? account.homeDir : homedir()
    let child
    try {
      child = isWinCmd
        ? spawn(`"${cliPath}"`, args, {
            env,
            cwd,
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
            shell: true,
          })
        : spawn(cliPath, args, {
            env,
            cwd,
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
          })
      try {
        child.stdin?.on('error', () => {})
        child.stdin?.end()
      } catch {}
    } catch (err) {
      finish({ status: 'error', message: String(err?.message || err), groups: [] })
      return
    }

    const timer = setTimeout(() => {
      try {
        if (isWinCmd && child.pid) {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
            windowsHide: true,
            stdio: 'ignore',
          })
        } else {
          child.kill('SIGKILL')
        }
      } catch {}
      const briefErr = stderr.trim().split(/\r?\n/)[0]?.slice(0, 80)
      finish({
        status: 'error',
        message: briefErr ? `agy 查询超时 (${briefErr})` : 'agy 查询超时',
        groups: [],
      })
    }, AGY_TIMEOUT_MS)

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_STDOUT_BYTES) stdout += chunk.toString('utf8')
    })
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 16 * 1024) stderr += chunk.toString('utf8')
    })
    child.on('error', (err) => {
      finish({ status: 'error', message: String(err?.message || err), groups: [] })
    })
    child.on('close', (code) => {
      if (code !== 0) {
        const hint = /not logged|authentication required|login/i.test(stderr + stdout)
          ? '未登录 agy'
          : `agy 退出码 ${code}`
        finish({ status: 'error', message: hint, groups: [] })
        return
      }
      try {
        const groups = parseAgyUsageJson(stdout)
        finish({ status: 'ok', groups })
      } catch (err) {
        finish({ status: 'error', message: String(err?.message || err), groups: [] })
      }
    })
  })
}

async function fetchAgyAll() {
  const cliPath = resolveAgyBinary()
  if (!cliPath) {
    return {
      status: 'missing',
      message: '未找到官方 agy CLI',
      accounts: [],
    }
  }
  const accounts = loadAgyAccounts()
  const results = []
  // Bounded concurrency (2) keeps CLI spawns gentle.
  for (let i = 0; i < accounts.length; i += 2) {
    const batch = accounts.slice(i, i + 2)
    const settled = await Promise.all(
      batch.map(async (acc) => {
        const res = await runAgyForAccount(cliPath, acc)
        return {
          id: acc.id,
          name: acc.name,
          email: acc.email,
          planTier: acc.planTier || '',
          isActive: acc.isActive,
          ...res,
        }
      }),
    )
    results.push(...settled)
  }
  const anyOk = results.some((r) => r.status === 'ok')
  return {
    status: anyOk ? 'ok' : 'error',
    accounts: results,
  }
}

export function apply(ctx) {
  let settings = loadSettings()
  let cache = null
  let lastFetchAt = 0
  let inflight = null

  const refresh = async (force = false) => {
    const now = Date.now()
    const ttlMs = settings.refreshMinutes * 60_000
    if (cache && !force && now - lastFetchAt < ttlMs) {
      return { settings, snapshot: cache, cached: true }
    }
    if (cache && force && now - lastFetchAt < MIN_FORCE_INTERVAL_MS) {
      return { settings, snapshot: cache, cached: true }
    }
    if (!inflight) {
      inflight = (async () => {
        const [deepseek, opencodeGo, agy] = await Promise.all([
          settings.providers.deepseek ? fetchDeepSeek(ctx) : Promise.resolve({ status: 'disabled', balances: [] }),
          settings.providers.opencodeGo ? fetchOpenCodeGo(ctx) : Promise.resolve({ status: 'disabled', windows: [] }),
          settings.providers.agy ? fetchAgyAll() : Promise.resolve({ status: 'disabled', accounts: [] }),
        ])
        cache = {
          updatedAt: Date.now(),
          deepseek,
          opencodeGo,
          agy,
        }
        lastFetchAt = cache.updatedAt
        return cache
      })().finally(() => {
        inflight = null
      })
    }
    const snapshot = await inflight
    return { settings, snapshot, cached: false }
  }

  const handleHttp = async (request) => {
    try {
      const url = new URL(request.url, 'http://localhost')
      if (request.method === 'GET') {
        const force = url.searchParams.get('force') === '1'
        const result = await refresh(force)
        return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
      }
      if (request.method === 'POST') {
        const body = await request.json().catch(() => ({}))
        if (body?.action === 'refresh') {
          const result = await refresh(true)
          return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
        }
        if (body?.action === 'saveSettings') {
          settings = saveSettings(body.settings)
          const result = await refresh(true)
          return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
        }
        return Response.json({ error: `未知操作: ${String(body?.action || '')}` }, { status: 400 })
      }
      return Response.json({ error: 'Method not allowed' }, { status: 405 })
    } catch (err) {
      return Response.json({ error: String(err?.message || err) }, { status: 500 })
    }
  }

  ctx.effect(
    () => ctx.connection.fetch.register({
      path: ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: handleHttp,
    }),
    'quota-lite: /api/dsh/quota-lite',
  )
}
