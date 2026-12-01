import { readFileSync, writeFileSync } from 'node:fs'

export function prepareMacDevSources() {
  // Only the disposable Mac worktree gets these changes.
  const edits = new Map()
  function replace(path, before, after) {
    const source = edits.get(path) ?? readFileSync(path, 'utf8')
    const index = source.indexOf(before)
    if (index === -1 || index !== source.lastIndexOf(before)) {
      throw new Error(`Mac Dev source anchor missing or ambiguous in ${path}: ${before}`)
    }
    edits.set(path, source.slice(0, index) + after + source.slice(index + before.length))
  }

  replace(
    'resources/darwin/bin/orca',
    'ELECTRON="$CONTENTS/MacOS/Orca"',
    `if [ -x "$CONTENTS/MacOS/Orca Dev" ]; then
	ELECTRON="$CONTENTS/MacOS/Orca Dev"
	: "\${ORCA_USER_DATA_PATH:=$HOME/Library/Application Support/orca-dev}"
	export ORCA_USER_DATA_PATH
else
	ELECTRON="$CONTENTS/MacOS/Orca"
fi`
  )

  replace(
    'src/main/startup/profile-startup/dev-instance-identity.ts',
    '      name: BASE_APP_NAME,\n      appName: BASE_APP_NAME,',
    '      name: `${BASE_APP_NAME} Dev`,\n      appName: `${BASE_APP_NAME} Dev`,'
  )

  const updater = 'src/main/updater'
  const state = `${updater}/lifecycle/updater-state.ts`
  replace(
    state,
    'export abstract class UpdaterState {',
    `export abstract class UpdaterState {
  protected isAutoUpdateDisabled(): boolean {
    return true
  }
`
  )
  replace(
    `${updater}/lifecycle/updater-download-install.ts`,
    '      app.isPackaged &&',
    '      app.isPackaged &&\n      !this.isAutoUpdateDisabled() &&'
  )
  for (const path of [
    'lifecycle/updater-menu-checks.ts',
    'lifecycle/updater-remote-status.ts',
    'lifecycle/updater-scheduling.ts',
    'lifecycle/updater-setup.ts',
    'releases/updater-build-selection.ts'
  ]) {
    replace(
      `${updater}/${path}`,
      'if (!app.isPackaged) {',
      'if (!app.isPackaged || this.isAutoUpdateDisabled()) {'
    )
  }
  replace(
    `${updater}/nudges/updater-nudge.ts`,
    'if (!app.isPackaged || !this.areBackgroundUpdateChecksEnabled()) {',
    'if (!app.isPackaged || this.isAutoUpdateDisabled() || !this.areBackgroundUpdateChecksEnabled()) {'
  )

  for (const [path, content] of edits) {
    writeFileSync(path, content)
  }
}
