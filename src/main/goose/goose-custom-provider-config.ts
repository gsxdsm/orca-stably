import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { resolveAbsoluteDirOverride } from '../../shared/file-access/absolute-dir-override'
import { readEnvironmentVariable } from '../../shared/shell/launch/environment-overlay'

export type GooseCustomModelMetadata = {
  readonly name: string
  readonly displayName?: string
  readonly description?: string
  readonly reasoning: boolean
}

export type GooseCustomProviderConfig = {
  readonly providerName: string
  readonly configPath: string
  readonly engine: string
  readonly baseUrl: string
  readonly isOpenAiCompatible: boolean
  readonly raw: Record<string, unknown>
  readonly modelsByName: ReadonlyMap<string, GooseCustomModelMetadata>
  readonly hasReasoningModels: boolean
  readonly hasModelLabels: boolean
  readonly defaultEffort?: GooseProxyEffort
}

export type GooseProxyEffort = 'off' | 'low' | 'medium' | 'high'

const VALID_EFFORTS: ReadonlySet<string> = new Set(['off', 'low', 'medium', 'high'])

export function normalizeGooseProxyEffort(value: string | undefined): GooseProxyEffort | undefined {
  if (!value) {
    return undefined
  }
  const lower = value.trim().toLowerCase()
  if (lower === 'max' || lower === 'xhigh') {
    return 'high'
  }
  if (lower === 'none' || lower === 'minimal') {
    return 'off'
  }
  return VALID_EFFORTS.has(lower) ? (lower as GooseProxyEffort) : undefined
}

export function mapGooseEffortToReasoningEffort(effort: string): string | undefined {
  const normalized = normalizeGooseProxyEffort(effort)
  if (!normalized) {
    return undefined
  }
  return normalized === 'off' ? 'none' : normalized
}

export function gooseConfigDir(env: NodeJS.ProcessEnv, homePath: string): string {
  const pathRoot = resolveAbsoluteDirOverride(readEnvironmentVariable(env, 'GOOSE_PATH_ROOT'), '')
  if (pathRoot) {
    return join(pathRoot, 'config')
  }
  if (process.platform === 'win32') {
    const appData = resolveAbsoluteDirOverride(
      readEnvironmentVariable(env, 'APPDATA'),
      join(homePath, 'AppData', 'Roaming')
    )
    return join(appData, 'Block', 'goose', 'config')
  }
  const xdgConfig = resolveAbsoluteDirOverride(
    readEnvironmentVariable(env, 'XDG_CONFIG_HOME'),
    join(homePath, '.config')
  )
  return join(xdgConfig, 'goose')
}

export function gooseDataDir(env: NodeJS.ProcessEnv, homePath: string): string {
  const pathRoot = resolveAbsoluteDirOverride(readEnvironmentVariable(env, 'GOOSE_PATH_ROOT'), '')
  if (pathRoot) {
    return join(pathRoot, 'data')
  }
  if (process.platform === 'win32') {
    const localAppData = resolveAbsoluteDirOverride(
      readEnvironmentVariable(env, 'LOCALAPPDATA'),
      join(homePath, 'AppData', 'Local')
    )
    return join(localAppData, 'Block', 'goose', 'data')
  }
  const xdgData = resolveAbsoluteDirOverride(
    readEnvironmentVariable(env, 'XDG_DATA_HOME'),
    join(homePath, '.local', 'share')
  )
  return join(xdgData, 'goose')
}

export function gooseStateDir(env: NodeJS.ProcessEnv, homePath: string): string {
  const pathRoot = resolveAbsoluteDirOverride(readEnvironmentVariable(env, 'GOOSE_PATH_ROOT'), '')
  if (pathRoot) {
    return join(pathRoot, 'state')
  }
  if (process.platform === 'win32') {
    const localAppData = resolveAbsoluteDirOverride(
      readEnvironmentVariable(env, 'LOCALAPPDATA'),
      join(homePath, 'AppData', 'Local')
    )
    return join(localAppData, 'Block', 'goose', 'state')
  }
  const xdgState = resolveAbsoluteDirOverride(
    readEnvironmentVariable(env, 'XDG_STATE_HOME'),
    join(homePath, '.local', 'state')
  )
  return join(xdgState, 'goose')
}

function parseSimpleYamlScalar(content: string, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const pattern = new RegExp(`^${key}\\s*:\\s*(.+?)\\s*$`, 'm')
    const match = pattern.exec(content)
    if (match?.[1]) {
      return match[1].replace(/^['"]|['"]$/g, '').trim() || undefined
    }
  }
  return undefined
}

export async function readGooseActiveProviderName(
  env: Readonly<Record<string, string>>,
  configDir: string
): Promise<{ providerName?: string; defaultEffort?: GooseProxyEffort }> {
  const envProvider = readEnvironmentVariable(env, 'GOOSE_PROVIDER')?.trim()
  const envEffort = normalizeGooseProxyEffort(readEnvironmentVariable(env, 'GOOSE_THINKING_EFFORT'))
  let yamlText = ''
  try {
    yamlText = await readFile(join(configDir, 'config.yaml'), 'utf8')
  } catch {
    return { providerName: envProvider || undefined, defaultEffort: envEffort }
  }
  const providerName =
    envProvider || parseSimpleYamlScalar(yamlText, ['GOOSE_PROVIDER', 'active_provider'])
  const defaultEffort =
    envEffort ??
    normalizeGooseProxyEffort(parseSimpleYamlScalar(yamlText, ['GOOSE_THINKING_EFFORT']))
  return { providerName, defaultEffort }
}

export async function loadGooseCustomProviderConfig(
  env: Readonly<Record<string, string>>,
  homePath: string
): Promise<GooseCustomProviderConfig | null> {
  const configDir = gooseConfigDir(env, homePath)
  const { providerName, defaultEffort } = await readGooseActiveProviderName(env, configDir)
  if (!providerName || /[\\/]/.test(providerName)) {
    return null
  }
  const configPath = join(configDir, 'custom_providers', `${providerName}.json`)
  let parsed: unknown
  try {
    parsed = JSON.parse(await readFile(configPath, 'utf8'))
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null
  }
  const raw = parsed as Record<string, unknown>
  const engine = typeof raw.engine === 'string' ? raw.engine.trim().toLowerCase() : ''
  const baseUrl = typeof raw.base_url === 'string' ? raw.base_url.trim() : ''
  const isOpenAiCompatible = engine === 'openai' || engine === 'openai_compatible'
  const modelsByName = new Map<string, GooseCustomModelMetadata>()
  let hasReasoningModels = false
  let hasModelLabels = false
  if (Array.isArray(raw.models)) {
    for (const item of raw.models) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        continue
      }
      const entry = item as Record<string, unknown>
      const name = typeof entry.name === 'string' ? entry.name.trim() : ''
      if (!name) {
        continue
      }
      const displayName =
        typeof entry.display_name === 'string' && entry.display_name.trim()
          ? entry.display_name.trim()
          : undefined
      const description =
        typeof entry.description === 'string' && entry.description.trim()
          ? entry.description.trim()
          : undefined
      const reasoning = entry.reasoning === true
      if (reasoning) {
        hasReasoningModels = true
      }
      if (displayName || description) {
        hasModelLabels = true
      }
      modelsByName.set(name, { name, displayName, description, reasoning })
    }
  }
  return {
    providerName,
    configPath,
    engine,
    baseUrl,
    isOpenAiCompatible,
    raw,
    modelsByName,
    hasReasoningModels,
    hasModelLabels,
    defaultEffort
  }
}
