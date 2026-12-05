/** Beads issue tracker RPCs on the execution host that holds the repository; spread into execution-host routes. */
export const MOBILE_BEADS_RPC_METHODS = [
  'beads.repos',
  'beads.status',
  'beads.init',
  'beads.list',
  'beads.ready',
  'beads.show',
  'beads.create',
  'beads.update',
  'beads.close',
  'beads.reopen',
  'beads.comment',
  'beads.depAdd',
  'beads.depRemove'
] as const
