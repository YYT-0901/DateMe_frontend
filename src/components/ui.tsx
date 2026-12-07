import * as Dialog from '@radix-ui/react-dialog'
import { CalendarDays, Smartphone, X } from 'lucide-react'
import {
  cloneElement,
  useId,
  useRef,
  type ComponentProps,
  type FormEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { statusLabels } from '../lib/copy'
import logoUrl from '../assets/logo.png'

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-icon" aria-hidden="true">
        <img src={logoUrl} alt="" className="brand-logo" />
      </span>
      <span>DateMe</span>
    </span>
  )
}

export const MOBILE_APP_DOWNLOAD_URL =
  ((import.meta.env.VITE_MOBILE_APP_DOWNLOAD_URL as string | undefined) ?? '').trim() ||
  'https://github.com/YYT-0901/DateMe_app/releases/latest'

export function DownloadAppLink({ className = '' }: { className?: string }) {
  return (
    <a
      className={`download-app-link ${className}`.trim()}
      href={MOBILE_APP_DOWNLOAD_URL}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Smartphone size={16} aria-hidden="true" />
      <span>下载手机端App</span>
    </a>
  )
}

export function Button({
  className = '',
  variant = 'secondary',
  type = 'button',
  ...props
}: ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'
}) {
  return <button type={type} className={`button button--${variant} ${className}`} {...props} />
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>{children}</section>
}

export function PanelBar({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="panel-bar">
      <h2>{children}</h2>
      {aside}
    </div>
  )
}

export function PageHeading({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  )
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'blue' | 'green' | 'amber' | 'red'
}) {
  return <span className={`badge badge--${tone}`}>{children}</span>
}

export function Status({ status }: { status: string }) {
  const tone =
    status === 'pending'
      ? 'amber'
      : ['confirmed', 'approved', 'accepted'].includes(status)
        ? 'green'
        : status === 'rejected'
          ? 'red'
          : 'neutral'
  return <Badge tone={tone}>{statusLabels[status] || status}</Badge>
}

export function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar" aria-hidden="true">
      {Array.from(name)[0] || '?'}
    </span>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <CalendarDays aria-hidden="true" />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  )
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <div className={`notice${error ? ' notice--error' : ''}`} role={error ? 'alert' : undefined}>
      {children}
    </div>
  )
}

export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly (readonly [T, ReactNode])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map(([key, caption]) => (
        <Button key={key} variant="quiet" aria-pressed={value === key} onClick={() => onChange(key)}>
          {caption}
        </Button>
      ))}
    </div>
  )
}

export function Field({
  label,
  children,
  hint,
}: {
  label: ReactNode
  children: ReactElement<{ id?: string; 'aria-describedby'?: string }>
  hint?: string
}) {
  const generated = useId()
  const id = children.props.id || generated
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, {
        id,
        'aria-describedby':
          [children.props['aria-describedby'], hint && `${id}-hint`].filter(Boolean).join(' ') || undefined,
      })}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  )
}

export function Modal({
  title,
  description,
  children,
  onClose,
  busy,
}: {
  title: string
  description: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
}) {
  const opener = useRef<HTMLElement | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="panel dialog"
          onInteractOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
            event.preventDefault()
            heading.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (opener.current?.isConnected && !document.querySelector('[role="dialog"]'))
              opener.current.focus({ preventScroll: true })
          }}
        >
          <div className="dialog-header">
            <div>
              <Dialog.Title ref={heading} tabIndex={-1}>
                {title}
              </Dialog.Title>
              <Dialog.Description>{description}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button className="icon-button" aria-label="关闭" disabled={busy}>
                <X size={19} aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <div className="dialog-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Form({
  onSubmit,
  busy,
  error,
  children,
  id,
}: {
  onSubmit: (data: FormData) => void
  busy: boolean
  error: string
  children: ReactNode
  id?: string
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!busy) onSubmit(new FormData(event.currentTarget))
  }
  return (
    <form id={id} className="form" onSubmit={submit} aria-busy={busy}>
      <fieldset disabled={busy}>{children}</fieldset>
      {error && <Notice error>{error}</Notice>}
    </form>
  )
}
