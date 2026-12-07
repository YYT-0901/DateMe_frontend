import { Bell, CheckCheck, Mail } from 'lucide-react'
import type { Notice as Message, Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { Badge, Button, Empty, Notice, PageHeading, Panel, PanelBar } from '../../components/ui'
import { useOperation } from '../../components/useOperation'
import { timestamp } from '../../lib/time'

const delivery: Record<string, string> = {
  pending: '邮件等待发送',
  sent: '邮件已发送',
  failed: '邮件发送失败',
  skipped: '已跳过过时邮件',
  disabled: '未开启邮件通知',
}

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
          {!item.read && <Badge tone="amber">未读</Badge>}
        </div>
        <p>{item.body}</p>
        <div className="actions">
          <Badge tone={item.email === 'failed' ? 'red' : item.email === 'sent' ? 'green' : 'neutral'}>
            {delivery[item.email] || delivery.pending}
          </Badge>
          {item.email === 'failed' && (
            <Button
              variant="quiet"
              disabled={operation.busy}
              onClick={() =>
                void operation.run(() =>
                  action('/api/notifications/retry', { id: item.id }, '邮件已加入重试队列。'),
                )
              }
            >
              重试发送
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
              查看相关预约
            </Button>
          )}
        </div>
        {operation.error && <Notice error>{operation.error}</Notice>}
      </div>
      <time dateTime={item.at}>{timestamp(item.at, zone)}</time>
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
  const operation = useOperation()
  const unread = state.notifications.filter((item) => !item.read).length
  return (
    <>
      <PageHeading title="消息" description="查看预约动态和邮件投递状态。">
        <Button
          disabled={!unread || operation.busy}
          onClick={() =>
            void operation.run(() => action('/api/notifications/read', { all: true }, '站内消息已标为已读。'))
          }
        >
          <CheckCheck size={17} aria-hidden="true" />
          全部标为已读
        </Button>
      </PageHeading>
      <Panel className="message-panel">
        <PanelBar aside={<span>{unread} 条未读</span>}>站内消息</PanelBar>
        {operation.error && <Notice error>{operation.error}</Notice>}
        {state.notifications.map((item) => (
          <MessageRow key={item.id} {...{ item, action, zone, onBooking }} />
        ))}
        {!state.notifications.length && <Empty title="暂无消息">预约和好友邀请的更新会显示在这里。</Empty>}
      </Panel>
    </>
  )
}
