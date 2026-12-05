/** Parses `bead:<beadId>` or `bead:<repoPathOrId>::<beadId>` body (without the `bead:` scheme). */
export function parseBotItemBeadRef(ref: string): { beadId: string; repoRef?: string } | null {
  const trimmed = ref.trim()
  if (!trimmed) {
    return null
  }
  const sepIndex = trimmed.lastIndexOf('::')
  if (sepIndex !== -1) {
    const repoRef = trimmed.slice(0, sepIndex).trim()
    const beadId = trimmed.slice(sepIndex + 2).trim()
    if (!repoRef || !beadId || /\s/.test(beadId) || beadId.startsWith('-')) {
      return null
    }
    return { beadId, repoRef }
  }
  if (/\s/.test(trimmed) || trimmed.startsWith('-')) {
    return null
  }
  return { beadId: trimmed }
}
