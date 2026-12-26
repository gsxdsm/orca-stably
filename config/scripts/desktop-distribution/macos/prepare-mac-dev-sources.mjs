import { readFileSync, writeFileSync } from 'node:fs'

export function prepareMacDevSources() {
  // Only the disposable Mac worktree gets these changes.
  const edits = new Map()
  function replace(path, before, after, expectedCount = 1) {
    const source = edits.get(path) ?? readFileSync(path, 'utf8')
    const parts = source.split(before)
    if (parts.length - 1 !== expectedCount) {
      throw new Error(
        `Mac Dev source anchor count mismatch in ${path} (expected ${expectedCount}, found ${parts.length - 1}): ${before}`
      )
    }
    edits.set(path, parts.join(after))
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
  replace(
    `${updater}/lifecycle/update-downloads.ts`,
    '      app.isPackaged &&',
    '      app.isPackaged &&\n      Boolean(false) &&'
  )
  for (const [path, expectedCount] of [
    ['checks/chosen-build-checks.ts', 1],
    ['checks/update-check-monitors.ts', 1],
    ['checks/update-checks.ts', 2],
    ['lifecycle/remote-server-updates.ts', 1],
    ['lifecycle/updater-setup.ts', 1]
  ]) {
    replace(
      `${updater}/${path}`,
      'if (!app.isPackaged) {',
      'if (!app.isPackaged || Boolean(true)) {',
      expectedCount
    )
  }

  for (const [path, content] of edits) {
    writeFileSync(path, content)
  }
}
