import type { Bot } from '../../shared/bot-types'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { applyBotAgentSetupEdit, getBotAgentSetupEdit } from '../automations/automation-bot-create'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { callBots, findBot } from './bot'
import { botAvatarUploadPng, readBotAvatarFile, uploadBotAvatarPng } from './bot-avatar-file'

function launchNote(updated: Bot): string {
  const model = updated.launch?.model ?? 'the default model'
  const effort = updated.launch?.options?.effort
  const effortNote = effort ? ` (effort ${effort})` : ''
  return `Updated ${updated.name} to use ${model}${effortNote}. On hosts that sync bot settings to open chats, chats using its defaults switch on their next turn.`
}

export const BOT_SET_HANDLERS: Record<string, CommandHandler> = {
  'bot set': async ({ flags, client, json }) => {
    const selector = getRequiredStringFlag(flags, 'bot')
    const edit = getBotAgentSetupEdit(flags)
    const avatarPath = flags.has('avatar') ? getOptionalStringFlag(flags, 'avatar') : undefined
    if (flags.has('avatar') && !avatarPath) {
      throw new RuntimeClientError('invalid_argument', 'Missing --avatar <path-to-png>.')
    }
    if (edit === undefined && avatarPath === undefined) {
      throw new RuntimeClientError('invalid_argument', 'Pass --model, --effort, --avatar or some.')
    }
    if (edit !== undefined && edit.kind !== 'set') {
      throw new RuntimeClientError('invalid_argument', 'Pass --model, --effort or both.')
    }
    // The picture is read and checked here, before anything is written.
    const png = avatarPath ? botAvatarUploadPng(await readBotAvatarFile(avatarPath)) : undefined

    const bot = await findBot(client, selector)
    const launch = edit ? applyBotAgentSetupEdit(bot, edit)?.launch : undefined
    if (
      edit &&
      (!launch ||
        (flags.has('model') && launch.model !== flags.get('model')) ||
        (flags.has('effort') && launch.options?.effort !== flags.get('effort')))
    ) {
      throw new RuntimeClientError('invalid_argument', 'Invalid launch choice')
    }

    const launchResult = launch
      ? await callBots<{ bot: Bot }>(client, 'bots.update', {
          botId: bot.id,
          updates: { launch }
        })
      : undefined
    // A launch write leaves the picture's revision alone, so the one read above still guards it.
    const avatarResult = png ? await uploadBotAvatarPng(client, bot, png) : undefined
    const result = avatarResult ?? launchResult!
    printResult(result, json, ({ bot: updated }) =>
      [
        ...(launchResult ? [launchNote(launchResult.result.bot)] : []),
        ...(avatarResult ? [`Set ${updated.name}'s picture.`] : [])
      ].join('\n')
    )
  }
}
