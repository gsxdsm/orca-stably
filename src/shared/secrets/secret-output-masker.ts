// Replaces secret values in a command's streamed output, like `op run` does: the value itself and
// its base64, base64url, URL- and JSON-escaped forms. Only a tail that could still grow into a form is
// held back between chunks, so prompts and partial lines still show at once.

export const CONCEALED = '<concealed by Orca>'
/** Shorter values would mask ordinary text; 1Password values this short aren't secrets. */
const MIN_MASKED_LENGTH = 4

function base64(value: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(value)) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
}

/** Every form a value may be printed in, longest first so a longer form wins over its parts. */
export function secretForms(value: string): string[] {
  if (value.length < MIN_MASKED_LENGTH) {
    return []
  }
  const b64 = base64(value)
  const unpadded = b64.replace(/=+$/, '')
  const forms = new Set([
    value,
    b64,
    unpadded,
    unpadded.replace(/\+/g, '-').replace(/\//g, '_'),
    encodeURIComponent(value),
    JSON.stringify(value).slice(1, -1)
  ])
  return [...forms]
    .filter((form) => form.length >= MIN_MASKED_LENGTH)
    .sort((a, b) => b.length - a.length)
}

export class SecretOutputMasker {
  private readonly forms: string[]
  private held = ''

  constructor(values: string[]) {
    this.forms = [...new Set(values.flatMap(secretForms))].sort((a, b) => b.length - a.length)
  }

  /** The masked text that is safe to print now. */
  push(chunk: string): string {
    const text = this.mask(this.held + chunk)
    const keep = this.heldTail(text)
    this.held = text.slice(text.length - keep)
    return text.slice(0, text.length - keep)
  }

  /** Whatever was held back, at the end of the stream. */
  flush(): string {
    const rest = this.held
    this.held = ''
    return rest
  }

  private mask(text: string): string {
    let out = text
    for (const form of this.forms) {
      if (out.includes(form)) {
        out = out.split(form).join(CONCEALED)
      }
    }
    return out
  }

  /** The length of the longest suffix of `text` that is a proper prefix of some form. */
  private heldTail(text: string): number {
    let best = 0
    for (const form of this.forms) {
      const max = Math.min(form.length - 1, text.length)
      for (let length = max; length > best; length--) {
        if (text.endsWith(form.slice(0, length))) {
          best = length
          break
        }
      }
    }
    return best
  }
}
