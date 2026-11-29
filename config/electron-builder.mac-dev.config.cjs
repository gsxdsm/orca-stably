const baseConfig = require('./electron-builder.config.cjs')

/** @type {import('electron-builder').Configuration} */
module.exports = {
  ...baseConfig,
  appId: 'com.gsxdsm.orca.dev',
  productName: 'Orca Dev',
  protocols: [{ name: 'Orca Dev', schemes: ['orca-dev'] }],
  extraMetadata: {
    ...baseConfig.extraMetadata,
    name: 'orca-dev'
  },
  mac: {
    ...baseConfig.mac,
    icon: 'resources/build/icon-dev.icns',
    target: [
      { target: 'dmg', arch: ['arm64'] },
      { target: 'zip', arch: ['arm64'] }
    ]
  },
  dmg: {
    ...baseConfig.dmg,
    artifactName: 'orca-dev-macos-${arch}.${ext}'
  },
  publish: null
}
