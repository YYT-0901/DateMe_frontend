import * as Dialog from '@radix-ui/react-dialog'
import { SquarePen, X } from 'lucide-react'
import { useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'

const minimumWidth = 360

export function SpriteDrawer({
  open,
  onOpenChange,
  trigger,
  onNewConversation,
  newConversationDisabled,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement | null
  onNewConversation: () => void
  newConversationDisabled: boolean
  children: ReactNode
}): ReactElement {
  const { t } = useI18n()
  const [width, setWidth] = useState(540)
  const heading = useRef<HTMLHeadingElement>(null)
  const maximumWidth = Math.max(minimumWidth, Math.min(1000, window.innerWidth - 48))

  function resize(next: number): void {
    setWidth(Math.max(minimumWidth, Math.min(maximumWidth, next)))
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="sprite-drawer-overlay" />
        <Dialog.Content
          className="panel sprite-drawer"
          style={{ width }}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            heading.current?.focus()
          }}
        >
          <div
            className="sprite-resizer"
            role="separator"
            aria-label={t.assistant.resizerAria}
            aria-orientation="vertical"
            aria-valuemin={minimumWidth}
            aria-valuemax={maximumWidth}
            aria-valuenow={Math.min(width, maximumWidth)}
            tabIndex={0}
            onPointerDown={(event) => {
              if (event.button !== 0) return
              event.preventDefault()
              event.currentTarget.focus()
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                resize(window.innerWidth - event.clientX)
            }}
            onPointerUp={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                event.currentTarget.releasePointerCapture(event.pointerId)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') {
                event.preventDefault()
                resize(width + 24)
              }
              if (event.key === 'ArrowRight') {
                event.preventDefault()
                resize(width - 24)
              }
              if (event.key === 'Home') {
                event.preventDefault()
                resize(minimumWidth)
              }
              if (event.key === 'End') {
                event.preventDefault()
                resize(maximumWidth)
              }
            }}
          />
          <div className="sprite-drawer-header">
            <div>
              <Dialog.Title ref={heading} tabIndex={-1}>
                {t.assistant.name}
              </Dialog.Title>
            </div>
            <div className="sprite-drawer-actions">
              <Button
                className="icon-button"
                aria-label={t.assistant.newChatAria}
                title={t.assistant.newChatAria}
                disabled={newConversationDisabled}
                onClick={onNewConversation}
              >
                <SquarePen size={19} aria-hidden="true" />
              </Button>
              <Dialog.Close asChild>
                <Button className="icon-button" aria-label={t.app.close}>
                  <X size={19} aria-hidden="true" />
                </Button>
              </Dialog.Close>
            </div>
          </div>
          <div className="sprite-drawer-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
