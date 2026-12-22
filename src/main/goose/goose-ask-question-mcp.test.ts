import { describe, expect, it } from 'vitest'
import {
  buildElicitationRequestFromAskQuestion,
  formatElicitationResultForAskQuestion
} from '../../shared/mcp-servers/mcp-ask-question-schema'
import { GOOSE_ACP_DIALECT } from '../acp/acp-dialects/goose-dialect'
import { acpFormElicitationPresentation } from '../acp/requests/acp-form-elicitation'
import { GOOSE_LAUNCH_SPEC } from './goose-acp-launch-spec'
import {
  createGooseAskQuestionMcpServers,
  GOOSE_ASK_QUESTION_MCP_SERVER_NAME,
  gooseAskQuestionMcpServers
} from './goose-ask-question-mcp'

describe('Goose ask_question ACP wiring', () => {
  it('advertises ACP form elicitation capability on GOOSE_ACP_DIALECT', () => {
    expect(GOOSE_ACP_DIALECT.clientCapabilities).toEqual({ elicitation: { form: {} } })
  })

  it('wires gooseAskQuestionMcpServers onto GOOSE_LAUNCH_SPEC.ownMcpServers', () => {
    expect(GOOSE_LAUNCH_SPEC.ownMcpServers).toBe(gooseAskQuestionMcpServers)
  })

  it('returns the stdio ask-question MCP server when the Orca CLI launcher exists', async () => {
    const loader = createGooseAskQuestionMcpServers({
      resolveLauncher: () => '/Applications/Orca.app/Contents/Resources/bin/orca',
      fileExists: async () => true,
      platform: 'darwin'
    })
    expect(await loader({ cwd: '/tmp', env: {}, version: '1.64.0' })).toEqual([
      {
        name: GOOSE_ASK_QUESTION_MCP_SERVER_NAME,
        command: '/Applications/Orca.app/Contents/Resources/bin/orca',
        args: ['mcp', 'ask-question'],
        env: []
      }
    ])
  })

  it('wraps .cmd launchers through cmd /c on Windows', async () => {
    const loader = createGooseAskQuestionMcpServers({
      resolveLauncher: () => 'C:\\Users\\dev\\orca-dev.cmd',
      fileExists: async () => true,
      platform: 'win32'
    })
    expect(await loader({ cwd: 'C:\\repo', env: {}, version: '1.64.0' })).toEqual([
      {
        name: GOOSE_ASK_QUESTION_MCP_SERVER_NAME,
        command: 'cmd',
        args: ['/c', 'C:\\Users\\dev\\orca-dev.cmd', 'mcp', 'ask-question'],
        env: []
      }
    ])
  })

  it('returns no servers when the launcher is missing', async () => {
    const loader = createGooseAskQuestionMcpServers({
      resolveLauncher: () => '/missing/orca',
      fileExists: async () => false,
      platform: 'linux'
    })
    expect(await loader({ cwd: '/tmp', env: {}, version: '1.64.0' })).toEqual([])
  })

  it('round-trips ask_question schemas through Orca acpFormElicitationPresentation', () => {
    const form = buildElicitationRequestFromAskQuestion({
      questions: [
        {
          header: 'Database',
          question: 'Which database should we use?',
          options: [{ label: 'Postgres', description: 'Managed SQL' }, 'SQLite']
        },
        {
          header: 'Features',
          question: 'Which features do you want?',
          options: ['Auth', 'Billing'],
          multiSelect: true
        },
        {
          header: 'Notes',
          question: 'Any extra constraints?'
        }
      ]
    })

    const presentation = acpFormElicitationPresentation({
      mode: 'form',
      message: form.message,
      requestedSchema: form.requestedSchema
    })
    expect(presentation.body.kind).toBe('question')
    const questions =
      presentation.body.kind === 'question' ? (presentation.body.questions ?? []) : []
    expect(questions).toHaveLength(3)
    expect(questions[0]?.options.map((option) => option.label)).toEqual([
      'Postgres — Managed SQL',
      'SQLite'
    ])
    expect(questions[0]?.freeTextQuestionId).toBe('q1')
    expect(questions[1]?.multiSelect).toBe(true)
    expect(questions[2]?.options).toEqual([])
    expect(questions[2]?.freeTextQuestionId).toBe('q3')

    const single = buildElicitationRequestFromAskQuestion({
      questions: [
        {
          header: 'Color',
          question: 'Which color do you prefer?',
          options: ['Blue', 'Green']
        }
      ]
    })
    const singlePresentation = acpFormElicitationPresentation({
      mode: 'form',
      message: single.message,
      requestedSchema: single.requestedSchema
    })
    expect(singlePresentation.body.kind).toBe('question')
    expect(
      singlePresentation.body.kind === 'question' ? singlePresentation.body.question : ''
    ).toBe('Color\n\nWhich color do you prefer?')

    const reply = presentation.reply({
      kind: 'answers',
      answers: [
        { questionId: 'q1', optionIds: ['o1'] },
        { questionId: 'q2', optionIds: ['o2'], other: 'Webhooks' },
        { questionId: 'q3', optionIds: [], other: 'Keep it lightweight' }
      ]
    })
    expect(formatElicitationResultForAskQuestion(reply, form.fields)).toEqual({
      status: 'answered',
      answers: [
        {
          question: 'Which database should we use?',
          selected: ['Postgres — Managed SQL']
        },
        {
          question: 'Which features do you want?',
          selected: ['Billing'],
          other: 'Webhooks'
        },
        {
          question: 'Any extra constraints?',
          selected: ['Keep it lightweight']
        }
      ]
    })
  })
})
