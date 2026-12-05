import type { HandlerGroup } from '../dispatch/handler-group-manifest'

export const BEADS_HANDLER_GROUP: HandlerGroup = {
  name: 'beads',
  keys: [
    'beads repos',
    'beads status',
    'beads init',
    'beads ready',
    'beads list',
    'beads show',
    'beads create',
    'beads update',
    'beads close',
    'beads reopen',
    'beads comment',
    'beads dep add',
    'beads dep remove',
    'beads start-worker'
  ],
  load: async () => (await import('./beads.js')).BEADS_HANDLERS
}
