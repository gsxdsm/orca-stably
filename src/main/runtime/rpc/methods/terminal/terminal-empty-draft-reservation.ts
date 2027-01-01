import type { OrcaRuntimeService } from '../../../orca-runtime'

type ReplyRuntime = {
  parts: {
    input: {
      getTerminalPromptRequestBinding: (
        handle: string
      ) => Pick<
        ReturnType<OrcaRuntimeService['parts']['input']['getTerminalPromptRequestBinding']>,
        'ptyId' | 'processIncarnation' | 'generation'
      >
    }
    queries: {
      readTerminal: (
        handle: string,
        options: { screen: true; limit: number }
      ) => Promise<{ draft?: string; source?: string }>
    }
    records: {
      terminalRunFacts: Pick<
        OrcaRuntimeService['parts']['records']['terminalRunFacts'],
        'readInputRevision' | 'hasUnobservedInput'
      >
    }
  }
}

export async function reserveEmptyTerminalDraft(runtime: ReplyRuntime, handle: string) {
  const binding = runtime.parts.input.getTerminalPromptRequestBinding(handle)
  let expectedRevision = runtime.parts.records.terminalRunFacts.readInputRevision(binding.ptyId)
  if (runtime.parts.records.terminalRunFacts.hasUnobservedInput(binding.ptyId)) {
    throw new Error('terminal_reply_draft_changed')
  }
  const screen = await runtime.parts.queries.readTerminal(handle, { screen: true, limit: 1 })
  if (screen.source !== 'screen' || screen.draft !== '') {
    throw new Error('terminal_reply_draft_changed')
  }
  // Reserve synchronously before each chunk and Enter; only this operation's next write may advance it.
  return (ptyId: string): void => {
    const current = runtime.parts.input.getTerminalPromptRequestBinding(handle)
    if (
      ptyId !== binding.ptyId ||
      current.ptyId !== binding.ptyId ||
      current.processIncarnation !== binding.processIncarnation ||
      current.generation !== binding.generation ||
      runtime.parts.records.terminalRunFacts.readInputRevision(ptyId) !== expectedRevision
    ) {
      throw new Error('terminal_reply_draft_changed')
    }
    expectedRevision += 1
  }
}
