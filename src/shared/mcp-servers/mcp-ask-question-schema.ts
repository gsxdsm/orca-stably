// Schema and answer-formatting helpers for `orca mcp ask-question`: converts `ask_question` tool
// calls into MCP form-elicitation schemas compatible with Orca's `acpFormElicitationPresentation`.

export const ASK_QUESTION_TOOL_NAME = 'ask_question'
const MAX_QUESTIONS = 4
const OTHER_VALUE = 'other'

export type AskQuestionOptionInput =
  | string
  | {
      label: string
      description?: string
    }

export type AskQuestionItemInput = {
  question: string
  header?: string
  options?: readonly AskQuestionOptionInput[]
  multiSelect?: boolean
  allowOther?: boolean
}

type NormalizedOption = {
  value: string
  label: string
}

export type NormalizedAskQuestionField = {
  key: string
  otherKey?: string
  question: string
  header?: string
  multiSelect: boolean
  options: NormalizedOption[]
}

export type BuiltElicitationForm = {
  message: string
  requestedSchema: {
    type: 'object'
    properties: Record<string, Record<string, unknown>>
    required: string[]
  }
  fields: NormalizedAskQuestionField[]
}

export type FormattedAskQuestionAnswer = {
  question: string
  selected: string[]
  other?: string
}

export const ASK_QUESTION_TOOL_DEFINITION = {
  name: ASK_QUESTION_TOOL_NAME,
  description:
    'Ask the user 1 to 4 interactive questions in Orca UI (multiple-choice single-select, multi-select, or free-text). ' +
    'Prefer this tool whenever you need the user to choose between options or clarify requirements instead of asking in plain text.',
  inputSchema: {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        minItems: 1,
        maxItems: MAX_QUESTIONS,
        description: 'One to four questions to display on the interactive question card.',
        items: {
          type: 'object',
          properties: {
            question: {
              type: 'string',
              description: 'The question to ask the user.'
            },
            header: {
              type: 'string',
              description: 'Optional short label shown as the question header (2-4 words).'
            },
            options: {
              type: 'array',
              description:
                'Choices for multiple-choice questions. Omit or leave empty for a free-text question.',
              items: {
                oneOf: [
                  { type: 'string' },
                  {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      description: { type: 'string' }
                    },
                    required: ['label']
                  }
                ]
              }
            },
            multiSelect: {
              type: 'boolean',
              description: 'Set true to allow selecting multiple options (default false).'
            },
            allowOther: {
              type: 'boolean',
              description:
                'Set true (default) to include a custom "Other" text input alongside multiple-choice options.'
            }
          },
          required: ['question']
        }
      }
    },
    required: ['questions']
  }
} as const

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeOptions(raw: unknown): NormalizedOption[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const options: NormalizedOption[] = []
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const label = entry.trim()
      if (label.length > 0) {
        options.push({ value: `opt_${options.length}`, label })
      }
      continue
    }
    if (isRecord(entry) && typeof entry.label === 'string') {
      const label = entry.label.trim()
      if (label.length === 0) {
        continue
      }
      const description =
        typeof entry.description === 'string' && entry.description.trim().length > 0
          ? entry.description.trim()
          : undefined
      options.push({
        value: `opt_${options.length}`,
        label: description ? `${label} — ${description}` : label
      })
    }
  }
  return options
}

function extractRawQuestions(args: unknown): unknown[] {
  if (!isRecord(args)) {
    return []
  }
  if (Array.isArray(args.questions)) {
    return args.questions
  }
  if (typeof args.question === 'string') {
    return [args]
  }
  return []
}

export function buildElicitationRequestFromAskQuestion(args: unknown): BuiltElicitationForm {
  const rawQuestions = extractRawQuestions(args)
  if (rawQuestions.length === 0) {
    throw new Error('ask_question requires at least one question.')
  }
  if (rawQuestions.length > MAX_QUESTIONS) {
    throw new Error(`ask_question supports at most ${MAX_QUESTIONS} questions at once.`)
  }

  const properties: Record<string, Record<string, unknown>> = {}
  const required: string[] = []
  const fields: NormalizedAskQuestionField[] = []

  for (const [index, raw] of rawQuestions.entries()) {
    if (!isRecord(raw) || typeof raw.question !== 'string' || raw.question.trim().length === 0) {
      throw new Error(`Question ${index + 1} must include a non-empty "question" string.`)
    }
    const question = raw.question.trim()
    const header =
      typeof raw.header === 'string' && raw.header.trim().length > 0 ? raw.header.trim() : undefined
    const options = normalizeOptions(raw.options)
    const multiSelect = raw.multiSelect === true && options.length > 0
    const allowOther = raw.allowOther !== false && options.length > 0
    const key = `q${index + 1}`
    const otherKey = allowOther ? `${key}_other` : undefined

    required.push(key)
    fields.push({ key, otherKey, question, header, multiSelect, options })

    const title = header ?? question
    const description = header ? question : undefined
    const baseMeta = {
      title,
      ...(description ? { description } : {})
    }

    if (options.length === 0) {
      properties[key] = {
        type: 'string',
        ...baseMeta
      }
      continue
    }

    const choices = [
      ...options.map((option) => ({ const: option.value, title: option.label })),
      ...(allowOther ? [{ const: OTHER_VALUE, title: 'Other' }] : [])
    ]

    properties[key] = multiSelect
      ? {
          type: 'array',
          ...baseMeta,
          items: { anyOf: choices }
        }
      : {
          type: 'string',
          ...baseMeta,
          oneOf: choices
        }

    if (otherKey) {
      properties[otherKey] = {
        type: 'string',
        title: `${title}: Other`,
        description: 'Enter a custom answer if you selected Other.'
      }
    }
  }

  return {
    message:
      fields.length === 1
        ? (fields[0]!.header ?? fields[0]!.question)
        : `Please answer ${fields.length} questions to continue.`,
    requestedSchema: {
      type: 'object',
      properties,
      required
    },
    fields
  }
}

export function formatElicitationResultForAskQuestion(
  result: unknown,
  fields: readonly NormalizedAskQuestionField[]
): {
  status: 'answered' | 'declined' | 'cancelled'
  answers: FormattedAskQuestionAnswer[]
} {
  if (!isRecord(result)) {
    return { status: 'cancelled', answers: [] }
  }
  const action = result.action
  if (action === 'decline') {
    return { status: 'declined', answers: [] }
  }
  if (action !== 'accept') {
    return { status: 'cancelled', answers: [] }
  }
  const content = isRecord(result.content) ? result.content : {}
  const answers = fields.map((field) => {
    const rawValue = content[field.key]
    const rawOther = field.otherKey ? content[field.otherKey] : undefined
    const other =
      typeof rawOther === 'string' && rawOther.trim().length > 0 ? rawOther.trim() : undefined

    if (field.options.length === 0) {
      const text = typeof rawValue === 'string' ? rawValue.trim() : ''
      return {
        question: field.question,
        selected: text.length > 0 ? [text] : []
      }
    }

    const labelByValue = new Map(field.options.map((option) => [option.value, option.label]))
    const rawList = Array.isArray(rawValue)
      ? rawValue.filter((entry): entry is string => typeof entry === 'string')
      : typeof rawValue === 'string'
        ? [rawValue]
        : []
    const selected = rawList
      .filter((value) => value !== OTHER_VALUE)
      .map((value) => labelByValue.get(value) ?? value)

    return {
      question: field.question,
      selected,
      ...(other ? { other } : {})
    }
  })

  return { status: 'answered', answers }
}
