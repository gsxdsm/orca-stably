import { expect, it } from 'vitest'
import { resolveMobileFloorClientId, terminalInputSourceForClient } from './terminal-input-delivery'

it('admits the paired headless reply as programmatic input without claiming a mobile subscriber', () => {
  const client = { id: 'orca-cli', type: 'desktop' } as const
  expect(
    terminalInputSourceForClient(client, { kind: 'paired-device', deviceId: 'paired-phone' })
  ).toBe('programmatic')
  expect(resolveMobileFloorClientId(null, client)).toBeNull()
  expect(terminalInputSourceForClient(client)).toBe('desktop')
})
