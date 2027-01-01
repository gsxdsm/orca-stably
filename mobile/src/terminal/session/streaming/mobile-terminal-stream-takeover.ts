// Another surface of this phone took the stream; remember it so this one yields instead of rearming.
export function noteTerminalStreamTakeover(
  data: Readonly<Record<string, unknown>>,
  handle: string,
  replacedHandles: { current: Set<string> },
  activeHandle: { current: string | null },
  activeAtSubscribe: string | null
): void {
  // A tab switch since subscribe already cleared markers; a late event must not re-add one.
  if (
    activeHandle.current === activeAtSubscribe &&
    data.type === 'end' &&
    data.reason === 'replaced'
  ) {
    replacedHandles.current.add(handle)
  }
}
