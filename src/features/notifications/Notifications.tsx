import { Bell, CheckCheck, Mail } from 'lucide-react'
import type { Notice as Message, Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { Badge, Button, Empty, Notice, PageHeading, Panel, PanelBar } from '../../components/ui'
import { useOperation } from '../../components/useOperation'
import { useI18n } from '../../lib/i18n'
import { timestamp } from '../../lib/time'

function MessageRow({
  item,
  action,
  zone,
  onBooking,
}: {
  item: Message
  action: Action
  zone: string
  onBooking: (id: string) => void
}) {
  const { locale, t } = useI18n()
  const operation = useOperation()
  return (
    <article className={`message-row${item.read ? '' : ' message-row--unread'}`}>
      <span className="message-icon">
        {item.email === 'failed' ? (
          <Mail size={21} aria-hidden="true" />
        ) : (
          <Bell size={21} aria-hidden="true" />
        )}
      </span>
      <div className="record-main">
        <div className="record-title">
          <h3>{item.title}</h3>
          {!item.read && <Badge tone="amber">{t.notifications.unreadBadge}</Badge>}
        </div>
        <p>{item.body}</p>
        <div className="actions">
          <Badge tone={item.email === 'failed' ? 'red' : item.email === 'sent' ? 'green' : 'neutral'}>
            {t.notifications.delivery[item.email] || t.notifications.delivery.pending}
          </Badge>
          {item.email === 'failed' && (
            <Button
              variant="quiet"
              disabled={operation.busy}
              onClick={() =>
                void operation.run(() =>
                  action('/api/notifications/retry', { id: item.id }, t.notifications.retryMailToast),
                )
              }
            >
              {t.notifications.retryMail}
            </Button>
          )}
          {item.booking && (
            <Button
              variant="quiet"
              disabled={operation.busy}
              onClick={() =>
                void operation.run(async () => {
                  if (!item.read) await action('/api/notifications/read', { id: item.id })
                  onBooking(item.booking)
                })
              }
            >
              {t.notifications.viewBooking}
            </Button>
          )}
        </div>
        {operation.error && <Notice error>{operation.error}</Notice>}
      </div>
      <time dateTime={item.at}>{timestamp(item.at, zone, locale)}</time>
    </article>
  )
}

export function Notifications({
  state,
  zone,
  action,
  onBooking,
}: {
  state: Snapshot
  zone: string
  action: Action
  onBooking: (id: string) => void
}) {
  const { t } = useI18n()
  const operation = useOperation()
  const unread = state.notifications.filter((item) => !item.read).length
  return (
    <>
      <PageHeading title={t.notifications.title} description={t.notifications.description}>
        <Button
          disabled={!unread || operation.busy}
          onClick={() =>
            void operation.run(() =>
              action('/api/notifications/read', { all: true }, t.notifications.markAllReadToast),
            )
          }
        >
          <CheckCheck size={17} aria-hidden="true" />
          {t.notifications.markAllRead}
        </Button>
      </PageHeading>
      <Panel className="message-panel">
        <PanelBar aside={<span>{t.notifications.unreadCount(unread)}</span>}>
          {t.notifications.inboxTitle}
        </PanelBar>
        {operation.error && <Notice error>{operation.error}</Notice>}
        {state.notifications.map((item) => (
          <MessageRow key={item.id} {...{ item, action, zone, onBooking }} />
        ))}
        {!state.notifications.length && (
          <Empty title={t.notifications.emptyTitle}>{t.notifications.emptyDesc}</Empty>
        )}
      </Panel>
    </>
  )
}
