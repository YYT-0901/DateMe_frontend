import { ArrowRight, History, LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Activity, Booking, BookingSummary, Proposal, Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { Badge, Button, Modal, Notice, Status } from '../../components/ui'
import { useOperation } from '../../components/useOperation'
import { nameOf, otherPerson, pendingProposal, person } from '../../lib/snapshot'
import { rangeLabel } from '../../lib/time'

type Actions = { action: Action; onClose: () => void }
type DetailProps = { state: Snapshot; zone: string; onClose: () => void }

function DetailFacts({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="facts">
      {rows.map(([label, content]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{content}</dd>
        </div>
      ))}
    </dl>
  )
}

export function BookingReplyButtons({ booking, action, onClose }: Actions & { booking: Pick<BookingSummary, 'id'> }) {
  const operation = useOperation()
  const reply = (accept: boolean) =>
    void operation.run(async () => {
      await action(
        '/api/bookings/reply',
        { id: booking.id, accept },
        accept ? '预约已确认，双方时间已占用。' : '已拒绝预约，双方会收到通知。',
      )
      onClose()
    })
  return (
    <>
      <div className="actions">
        <Button disabled={operation.busy} onClick={() => reply(false)}>
          拒绝
        </Button>
        <Button disabled={operation.busy} variant="primary" onClick={() => reply(true)}>
          接受预约
        </Button>
      </div>
      {operation.error && <Notice error>{operation.error}</Notice>}
    </>
  )
}

export function ActivityDetails({
  activity,
  state,
  zone,
  now,
  onClose,
  onVisibility,
  onChooseTime,
  onEdit,
  onDelete,
}: DetailProps & {
  activity: Activity
  now: number
  onVisibility: () => void
  onChooseTime: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const own = activity.owner === state.viewer
  const canModify = own && activity.readable && !activity.bookingId && Date.parse(activity.start) > now
  const requesterName =
    activity.readable && activity.bookingId
      ? activity.requesterName || person(state, activity.requester)?.name
      : undefined
  return (
    <Modal title={activity.title} description={rangeLabel(activity, zone, true)} onClose={onClose}>
      {!activity.readable ? (
        <>
          <Badge>
            <LockKeyhole size={13} aria-hidden="true" />
            {activity.publishName ? '仅公开名称' : '详情受保护'}
          </Badge>
          <Notice>这段时间已被占用。地点、备注及参与者信息只向获授权的人开放。</Notice>
          <div className="dialog-actions">
            <Button variant="primary" onClick={onChooseTime}>
              换一个时间
            </Button>
          </div>
        </>
      ) : (
        <>
          <Badge tone={activity.bookingId ? 'blue' : 'green'}>
            {activity.bookingId ? '预约活动' : '自建活动'}
          </Badge>
          <DetailFacts
            rows={[
              ['日程主人', nameOf(state, activity.owner)],
              ...(requesterName ? ([['预约人', requesterName]] as const) : []),
              ['地点', activity.place || '暂无'],
              ['备注', activity.notes || '暂无'],
              ['展示时区', zone],
            ]}
          />
          <Notice>
            <LockKeyhole size={15} aria-hidden="true" />
            {own ? '你是日程主人，可以为这条活动单独设置可见性。' : '日程主人已将这条活动的详情授权给你。'}
          </Notice>
          <div className="dialog-actions">
            {own ? (
              <>
                <Button onClick={onVisibility}>设置可见性</Button>
                {canModify && (
                  <>
                    <Button variant="primary" onClick={onEdit}>
                      编辑
                    </Button>
                    <Button variant="danger" onClick={onDelete}>
                      删除
                    </Button>
                  </>
                )}
              </>
            ) : (
              <Button onClick={onClose}>知道了</Button>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}

function ProposalSummary({
  booking,
  proposal,
  zone,
}: {
  booking: Booking
  proposal: Proposal
  zone: string
}) {
  return (
    <div className="proposal-summary">
      <div>
        <small>当前正式版本 v{booking.revision}</small>
        <strong>{rangeLabel(booking, zone, true)}</strong>
      </div>
      {proposal.kind === 'change' && (
        <>
          <ArrowRight size={17} aria-hidden="true" />
          <div>
            <small>申请的新时间</small>
            <strong>{rangeLabel(proposal, zone, true)}</strong>
          </div>
        </>
      )}
    </div>
  )
}

export function BookingDetails({
  booking,
  state,
  zone,
  now,
  action,
  onClose,
  onVisibility,
  onProposal,
  onNewProposal,
}: DetailProps &
  Actions & {
    booking: Booking
    now: number
    onVisibility: () => void
    onProposal: (proposal: Proposal) => void
    onNewProposal: (kind: 'change' | 'cancel') => void
  }) {
  const operation = useOperation()
  const own = booking.owner === state.viewer
  const pending = pendingProposal(state, booking.id)
  const confirmed = booking.status === 'confirmed'
  const future = Date.parse(booking.start) > now
  return (
    <Modal
      title={booking.title}
      description={`与 ${nameOf(state, otherPerson(state, booking))} 的约定`}
      onClose={onClose}
      busy={operation.busy}
    >
      <div className="detail-hero">
        <div className="actions">
          <Status status={booking.status} />
          {booking.revision > 0 && <Badge tone="blue">正式版本 v{booking.revision}</Badge>}
        </div>
        <strong>{rangeLabel(booking, zone, true)}</strong>
      </div>
      <DetailFacts
        rows={[
          ['日程主人', nameOf(state, booking.owner)],
          ['预约人', nameOf(state, booking.requester)],
          ['展示时区', zone],
          ['地点', booking.place || '地点待商量'],
          ['备注', booking.notes || '暂无备注'],
        ]}
      />
      <Notice>
        <LockKeyhole size={15} aria-hidden="true" />
        预约双方始终可以查看本次预约详情。
      </Notice>
      {pending && (
        <>
          <Notice>
            {nameOf(state, pending.from)}提交了{pending.kind === 'change' ? '改期' : '取消'}
            申请。对方同意前，原约定保持不变。
          </Notice>
          <ProposalSummary booking={booking} proposal={pending} zone={zone} />
        </>
      )}
      {booking.reason && <Notice>{booking.reason}</Notice>}
      {confirmed && !future && <Notice>活动已开始或已过去，无法申请改期或取消。</Notice>}
      <h3 className="with-icon">
        <History size={18} aria-hidden="true" />
        正式版本链
      </h3>
      {booking.versions.length ? (
        <ol className="versions">
          {[...booking.versions].reverse().map((version) => (
            <li key={version.id}>
              <div>
                <strong>v{version.number}</strong>{' '}
                {version.number === booking.revision ? '当前正式版本' : '历史版本'}
              </div>
              <span>
                {rangeLabel(version, zone, true)} · {nameOf(state, version.by)}确认
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">预约确认后会生成首个正式版本。</p>
      )}
      {operation.error && <Notice error>{operation.error}</Notice>}
      <div className="dialog-actions">
        {booking.status === 'pending' &&
          (own ? (
            <BookingReplyButtons {...{ booking, action, onClose }} />
          ) : (
            <Button
              disabled={operation.busy}
              variant="danger"
              onClick={() =>
                void operation.run(async () => {
                  await action('/api/bookings/withdraw', { id: booking.id }, '预约请求已撤回。')
                  onClose()
                })
              }
            >
              撤回请求
            </Button>
          ))}
        {confirmed && own && <Button onClick={onVisibility}>可见性</Button>}
        {confirmed &&
          (pending ? (
            <Button variant="primary" onClick={() => onProposal(pending)}>
              查看待处理申请
            </Button>
          ) : (
            <>
              <Button disabled={!future} onClick={() => onNewProposal('change')}>
                申请改期
              </Button>
              <Button disabled={!future} variant="danger" onClick={() => onNewProposal('cancel')}>
                申请取消
              </Button>
            </>
          ))}
      </div>
    </Modal>
  )
}

export function ProposalDetails({
  booking,
  proposal,
  state,
  zone,
  action,
  onClose,
  onBack,
}: DetailProps &
  Actions & {
    booking: Booking
    proposal: Proposal
    onBack: () => void
  }) {
  const operation = useOperation()
  const change = proposal.kind === 'change'
  const canReply = proposal.to === state.viewer && proposal.status === 'pending'
  const reply = (accept: boolean) =>
    void operation.run(async () => {
      await action(
        '/api/proposals/reply',
        { id: proposal.id, accept },
        accept ? '已同意申请，正式约定已更新。' : '未同意本次申请，原约定保持不变。',
      )
      onClose()
    })
  return (
    <Modal
      title={change ? '改期申请' : '取消申请'}
      description={`${nameOf(state, proposal.from)} · ${booking.title}`}
      onClose={onClose}
      busy={operation.busy}
    >
      <Status status={proposal.status} />
      <ProposalSummary {...{ booking, proposal, zone }} />
      <DetailFacts
        rows={[
          ['申请原因', proposal.reason || '暂无说明'],
          ['基于正式版本', `v${proposal.base}`],
        ]}
      />
      {proposal.status === 'pending' && <Notice>同意前，原预约和时间占用保持不变。</Notice>}
      {operation.error && <Notice error>{operation.error}</Notice>}
      <div className="dialog-actions">
        <Button onClick={onBack} disabled={operation.busy}>
          返回预约详情
        </Button>
        {canReply && (
          <>
            <Button disabled={operation.busy} onClick={() => reply(false)}>
              不同意
            </Button>
            <Button
              disabled={operation.busy}
              variant={change ? 'primary' : 'danger'}
              onClick={() => reply(true)}
            >
              {change ? '同意改期' : '同意取消'}
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
