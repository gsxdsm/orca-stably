import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  BOT_TASKS_LIST_DEFAULT_WIDTH,
  BOT_TASKS_LIST_KEYBOARD_LARGE_STEP,
  BOT_TASKS_LIST_KEYBOARD_STEP,
  BOT_TASKS_LIST_MIN_WIDTH,
  clampBotTasksListWidth,
  computeBotTasksListMaxWidth,
  readStoredBotTasksListWidth,
  writeStoredBotTasksListWidth
} from './bot-tasks-list-resize'

type BotTasksSplitPaneProps = {
  list: React.ReactNode
  detail: React.ReactNode
}

export function BotTasksSplitPane({ list, detail }: BotTasksSplitPaneProps): React.JSX.Element {
  const t = useTranslate()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [preferredWidth, setPreferredWidth] = useState<number>(readStoredBotTasksListWidth)
  const [containerWidth, setContainerWidth] = useState<number | null>(null)
  const [isResizing, setIsResizing] = useState(false)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) {
      return
    }
    const updateWidth = (): void => {
      const next = el.getBoundingClientRect().width
      if (next > 0) {
        setContainerWidth(next)
      }
    }
    updateWidth()
    if (typeof ResizeObserver === 'undefined') {
      return
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry && entry.contentRect.width > 0) {
        setContainerWidth(entry.contentRect.width)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  const maxWidth = computeBotTasksListMaxWidth(containerWidth)
  const effectiveWidth = clampBotTasksListWidth(preferredWidth, containerWidth)

  const commitWidth = useCallback(
    (nextWidth: number) => {
      const clamped = clampBotTasksListWidth(nextWidth, containerWidth)
      setPreferredWidth(clamped)
      writeStoredBotTasksListWidth(clamped)
    },
    [containerWidth]
  )

  const handleResetWidth = useCallback(() => {
    commitWidth(BOT_TASKS_LIST_DEFAULT_WIDTH)
  }, [commitWidth])

  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return
      }
      event.preventDefault()
      dragCleanupRef.current?.()

      const startX = event.clientX
      const startWidth = effectiveWidth
      const liveContainerWidth =
        containerRef.current?.getBoundingClientRect().width || containerWidth
      const prevCursor = document.body.style.cursor
      const prevUserSelect = document.body.style.userSelect

      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
      setIsResizing(true)

      let latestWidth = startWidth

      const onMove = (moveEvent: PointerEvent): void => {
        latestWidth = clampBotTasksListWidth(
          startWidth + (moveEvent.clientX - startX),
          liveContainerWidth
        )
        setPreferredWidth(latestWidth)
      }

      const cleanup = (): void => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onEnd)
        window.removeEventListener('pointercancel', onEnd)
        document.body.style.cursor = prevCursor
        document.body.style.userSelect = prevUserSelect
        setIsResizing(false)
        dragCleanupRef.current = null
      }

      const onEnd = (endEvent: PointerEvent): void => {
        latestWidth = clampBotTasksListWidth(
          startWidth + (endEvent.clientX - startX),
          liveContainerWidth
        )
        setPreferredWidth(latestWidth)
        writeStoredBotTasksListWidth(latestWidth)
        cleanup()
      }

      dragCleanupRef.current = cleanup
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onEnd)
      window.addEventListener('pointercancel', onEnd)
    },
    [containerWidth, effectiveWidth]
  )

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey
        ? BOT_TASKS_LIST_KEYBOARD_LARGE_STEP
        : BOT_TASKS_LIST_KEYBOARD_STEP
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault()
          commitWidth(effectiveWidth - step)
          break
        case 'ArrowRight':
          event.preventDefault()
          commitWidth(effectiveWidth + step)
          break
        case 'Home':
          event.preventDefault()
          commitWidth(BOT_TASKS_LIST_MIN_WIDTH)
          break
        case 'End':
          event.preventDefault()
          commitWidth(maxWidth)
          break
      }
    },
    [commitWidth, effectiveWidth, maxWidth]
  )

  return (
    <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
      <div
        data-testid="bot-tasks-list-pane"
        style={{ '--bot-tasks-list-width': `${effectiveWidth}px` } as React.CSSProperties}
        className="relative flex min-h-0 w-full flex-col border-border/60 md:w-[var(--bot-tasks-list-width)] md:shrink-0 md:border-r"
      >
        {list}
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={t('botTasks.list.resize', 'Resize task list')}
          aria-valuemin={BOT_TASKS_LIST_MIN_WIDTH}
          aria-valuemax={maxWidth}
          aria-valuenow={effectiveWidth}
          title={t('botTasks.list.resizeHint', 'Drag to resize (double-click to reset)')}
          data-testid="bot-tasks-list-resize-handle"
          onPointerDown={handleResizePointerDown}
          onDoubleClick={handleResetWidth}
          onKeyDown={handleResizeKeyDown}
          className={cn(
            'group absolute inset-y-0 -right-1.5 z-20 hidden w-3 cursor-col-resize touch-none select-none items-stretch justify-center outline-none md:flex',
            isResizing && 'bg-ring/10'
          )}
        >
          <div
            className={cn(
              'h-full w-[2px] bg-transparent transition-colors group-hover:bg-ring/50 group-focus-visible:bg-ring',
              isResizing && 'bg-ring'
            )}
          />
        </div>
      </div>

      <div
        data-testid="bot-tasks-detail-pane"
        className="hidden min-h-0 min-w-0 flex-1 flex-col bg-background md:flex"
      >
        {detail}
      </div>
    </div>
  )
}
