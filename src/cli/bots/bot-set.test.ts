import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { PNG } from 'pngjs'
import type { BotUpdateParams } from '../../shared/rpc-contract/bots-params'
import type { BotAvatarUploadParams } from '../../shared/rpc-contract/bot-avatar-params'
import { getRuntimeMetadataPath } from '../../shared/remote-runtime/bootstrap/runtime-bootstrap'
import { runCliMain } from '../cli-main'
import { BOT_AVATAR_CLI_MAX_BYTES } from './bot-avatar-file'

it('changes only the requested launch choices and preserves them when an edit is refused', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'orca-bot-set-'))
  const windows = process.platform === 'win32'
  const endpoint = windows
    ? `\\\\.\\pipe\\orca-bot-set-${randomUUID()}`
    : join(profile, 'runtime.sock')
  const runtimeId = 'bot-set-test-runtime'
  const bot: {
    id: string
    name: string
    agent: string
    launch: unknown
    avatar?: string
    avatarRevision?: number
    avatarRevisionEpoch?: string
  } = {
    id: 'bot:fixture',
    name: 'Fixture bot',
    agent: 'pi',
    launch: { model: 'fixture/old-model', options: { effort: 'low' } },
    avatarRevision: 3,
    avatarRevisionEpoch: randomUUID()
  }
  let updateRefused = false
  let changeAfterList = false
  const uploads: BotAvatarUploadParams[] = []
  const server = createServer((socket) => {
    socket.setEncoding('utf8')
    let input = ''
    socket.on('data', (chunk: string) => {
      input += chunk
      if (!input.endsWith('\n')) {
        return
      }
      const request: {
        id: string
        method: string
        params?: BotUpdateParams & BotAvatarUploadParams
      } = JSON.parse(input)
      const meta = { id: request.id, _meta: { runtimeId } }
      const upload = request.params
      if (request.method === 'bots.avatar.upload' && upload) {
        uploads.push(upload)
        const changed =
          upload.expectedAvatarRevision !== bot.avatarRevision ||
          upload.expectedAvatarEpoch !== bot.avatarRevisionEpoch
        if (changed) {
          const error = { code: 'bot_avatar_changed', message: 'bot_avatar_changed' }
          socket.end(`${JSON.stringify({ ...meta, ok: false, error })}\n`)
          return
        }
        Object.assign(bot, { avatar: 'upload:x', avatarRevision: (bot.avatarRevision ?? 0) + 1 })
        socket.end(`${JSON.stringify({ ...meta, ok: true, result: { bot } })}\n`)
        return
      }
      if (request.method === 'bots.list') {
        socket.end(`${JSON.stringify({ ...meta, ok: true, result: { bots: [bot] } })}\n`)
        if (changeAfterList) {
          bot.avatarRevision = (bot.avatarRevision ?? 0) + 1
        }
        return
      }
      const launch = request.params?.updates.launch
      if (
        request.method === 'bots.update' &&
        request.params?.botId === bot.id &&
        launch &&
        !updateRefused
      ) {
        Object.assign(bot, { launch })
        socket.end(`${JSON.stringify({ ...meta, ok: true, result: { bot } })}\n`)
        return
      }
      const error = { code: 'internal_error', message: 'Fixture host refused the update' }
      socket.end(`${JSON.stringify({ ...meta, ok: false, error })}\n`)
    })
  })
  const originalExitCode = process.exitCode
  const output = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.stubEnv('ORCA_USER_DATA_PATH', profile)
  vi.stubEnv('ORCA_SESSION_TOOL_TOKEN', undefined)
  vi.stubEnv('ORCA_TERMINAL_HANDLE', undefined)
  try {
    server.listen(endpoint)
    await once(server, 'listening')
    await writeFile(
      getRuntimeMetadataPath(profile),
      JSON.stringify({
        runtimeId,
        pid: process.pid,
        authToken: 'fixture',
        startedAt: 1,
        transports: [{ kind: windows ? 'named-pipe' : 'unix', endpoint }]
      }),
      { mode: 0o600 }
    )

    const set = async (...args: string[]) => {
      process.exitCode = undefined
      await runCliMain(
        ['bot', 'set', '--bot', bot.name, '--environment', 'local', '--json', ...args],
        profile
      )
      return JSON.parse(output.mock.lastCall![0])
    }

    await set('--model', 'fixture/new-model')
    expect(bot.launch).toEqual({ model: 'fixture/new-model', options: { effort: 'low' } })
    await set('--effort', 'high')
    expect(bot.launch).toEqual({ model: 'fixture/new-model', options: { effort: 'high' } })

    expect(await set()).toMatchObject({ ok: false, error: { code: 'invalid_argument' } })
    expect(await set('--model', 'bare-model')).toMatchObject({
      ok: false,
      error: { code: 'invalid_argument', message: expect.stringContaining('provider/id') }
    })
    for (const blank of ['', ' ']) {
      const invalidChoice = { ok: false, error: { code: 'invalid_argument' } }
      expect(await set('--model', blank, '--effort', 'medium')).toMatchObject(invalidChoice)
      expect(await set('--model', 'fixture/other-model', '--effort', blank)).toMatchObject(
        invalidChoice
      )
    }
    const picture = (width: number, height: number) => {
      const path = join(profile, `${width}x${height}-${randomUUID()}.png`)
      return writeFile(path, PNG.sync.write(new PNG({ width, height }))).then(() => path)
    }
    const square = await picture(512, 512)
    expect(await set('--avatar', square)).toMatchObject({ ok: true })
    expect(uploads.at(-1)).toMatchObject({ botId: bot.id, expectedAvatarRevision: 3 })
    expect(bot.avatarRevision).toBe(4)

    const refused = (code: string, text: string) => ({
      ok: false,
      error: { code, message: expect.stringContaining(text) }
    })
    const uploadCount = uploads.length
    expect(await set('--avatar', await picture(512, 400))).toMatchObject(
      refused('invalid_argument', '512x400')
    )
    expect(await set('--avatar', await picture(256, 256))).toMatchObject(
      refused('invalid_argument', '256x256')
    )
    const jpeg = join(profile, 'photo.jpg')
    await writeFile(jpeg, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]))
    expect(await set('--avatar', jpeg)).toMatchObject(refused('invalid_argument', 'JPEG'))
    // A valid PNG padded after IEND to exactly `bytes`: the largest fits the real transport, one more is refused.
    const padded = async (bytes: number) => {
      const png = PNG.sync.write(new PNG({ width: 512, height: 512 }))
      const path = join(profile, `padded-${bytes}.png`)
      await writeFile(path, Buffer.concat([png, Buffer.alloc(bytes - png.byteLength)]))
      return path
    }
    expect(await set('--avatar', await padded(BOT_AVATAR_CLI_MAX_BYTES + 1))).toMatchObject(
      refused('invalid_argument', 'at most 572 KB')
    )
    expect(uploads.length).toBe(uploadCount)
    expect(await set('--avatar', await padded(BOT_AVATAR_CLI_MAX_BYTES))).toMatchObject({
      ok: true
    })
    expect(uploads.at(-1)!.png.length).toBe(Math.ceil(BOT_AVATAR_CLI_MAX_BYTES / 3) * 4)
    bot.avatarRevision = 4
    const uploadsAfterFit = uploads.length
    expect(await set('--avatar', join(profile, 'missing.png'))).toMatchObject(
      refused('invalid_argument', "Can't read")
    )
    expect(await set('--avatar')).toMatchObject(refused('invalid_argument', '--avatar'))
    expect(uploads.length).toBe(uploadsAfterFit)

    // Another window changed the picture between this read and the write: nothing is overwritten.
    changeAfterList = true
    expect(await set('--avatar', square)).toMatchObject(refused('bot_avatar_changed', 'changed'))
    expect(uploads.at(-1)).toMatchObject({ expectedAvatarRevision: 4 })
    expect(bot.avatarRevision).toBe(5)

    updateRefused = true
    expect(await set('--effort', 'medium')).toMatchObject({
      ok: false,
      error: { message: 'Fixture host refused the update' }
    })
    expect(bot.launch).toEqual({ model: 'fixture/new-model', options: { effort: 'high' } })
  } finally {
    process.exitCode = originalExitCode
    output.mockRestore()
    vi.unstubAllEnvs()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await rm(profile, { recursive: true })
  }
})
