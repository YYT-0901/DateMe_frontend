import { ArrowRight, Clock3, MapPin, Plus } from 'lucide-react'
import { useState } from 'react'
import type { BookingSummary, Proposal, Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { Avatar, Badge, Button, Choices, Empty, PageHeading, Panel, Status } from '../../components/ui'
import { statusLabels } from '../../lib/copy'
import { isParticipant, nameOf, otherPerson, pendingCount, pendingProposal } from '../../lib/snapshot'
import { rangeLabel, zoneLabel, zonedParts } from '../../lib/time'
import { BookingReplyButtons } from './BookingDetails'

export type BookingView = 'inbox' | 'sent' | 'received' | 'all'
const statuses = ['pending', 'confirmed', 'rejected', 'withdrawn', 'cancelled', 'expired'] as const
const requestTypes = {
  booking: { label: '预约申请', tone: 'green' },
  change: { label: '改期申请', tone: 'blue' },
  cancel: { label: '取消申请', tone: 'red' },
} as const

export function Bookings({
  state,
  zone,
  view,
  setView,
  action,
  onCreate,
  onOpen,
  onProposal,
}: {
  state: Snapshot
  zone: string
  view: BookingView
  setView: (value: BookingView) => void
  action: Action
  onCreate: () => void
  onOpen: (booking: BookingSummary) => void
  onProposal: (proposal: Proposal) => void
}) {
  const [filter, setFilter] = useState('all')
  const bookings = state.bookings.filter((booking) => {
    if (!isParticipant(state, booking) || (filter !== 'all' && booking.status !== filter)) return false
    if (view === 'sent') return booking.requester === state.viewer
    if (view === 'received') return booking.owner === state.viewer
    if (view === 'inbox')
      return (
        (booking.owner === state.viewer && booking.status === 'pending') ||
        pendingProposal(state, booking.id)?.to === state.viewer
      )
    return true
  })
  const pending = pendingCount(state)

  return (
    <>
      <PageHeading title="预约" description="查看你发出的邀约、收到的请求和变更申请。">
        <Button variant="primary" onClick={onCreate}>
          <Plus size={18} aria-hidden="true" />
          发起预约
        </Button>
      </PageHeading>
      <Panel className="filter-panel">
        <Choices
          label="预约分类"
          value={view}
          onChange={(next) => {
            setFilter('all')
            setView(next)
          }}
          options={[
            ['inbox', `待我处理${pending ? ` (${pending})` : ''}`],
            ['sent', '我发出的'],
            ['received', '我收到的'],
            ['all', '全部预约'],
          ]}
        />
        <div className="filter-bar">
          <span>
            {bookings.length} 个预约 · {zoneLabel(zone)}
          </span>
          <label>
            状态{' '}
            <select
              aria-label="按预约状态筛选"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="all">全部状态</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Panel>
      <div className="records">
        {bookings.map((booking) => {
          const date = zonedParts(booking.start, zone).day
          const proposal = pendingProposal(state, booking.id)
          const requestKind = view === 'inbox' ? (proposal?.kind ?? 'booking') : undefined
          const requestType = requestKind ? requestTypes[requestKind] : undefined
          const other = nameOf(state, otherPerson(state, booking))
          return (
            <article
              className="panel booking-card"
              key={booking.id}
              data-booking={booking.id}
              data-request-kind={requestKind}
            >
              <div className="date-tile">
                <small>{Number(date.slice(5, 7))}月</small>
                <strong>{date.slice(8)}</strong>
              </div>
              <div className="record-main">
                <div className="record-title">
                  <h2>
                    <button onClick={() => onOpen(booking)}>{booking.title}</button>
                  </h2>
                  {requestType && <Badge tone={requestType.tone}>{requestType.label}</Badge>}
                  {view !== 'inbox' && <Status status={booking.status} />}
                  {booking.revision > 0 && <Badge tone="blue">v{booking.revision}</Badge>}
                </div>
                <div className="record-meta">
                  <span>
                    <Avatar name={other} />
                    {other} · {booking.owner === state.viewer ? 'TA 约我' : '我约 TA'}
                  </span>
                  <span>
                    <Clock3 size={15} aria-hidden="true" />
                    {rangeLabel(booking, zone, true)}
                  </span>
                  <span>
                    <MapPin size={15} aria-hidden="true" />
                    {booking.place || '地点待商量'}
                  </span>
                </div>
                {proposal && (
                  <p className="record-note">
                    {requestTypes[proposal.kind].label}
                    {proposal.to === state.viewer ? '待你处理' : '已发出'} · 原约定保持不变
                  </p>
                )}
                {!proposal && booking.status === 'pending' && (
                  <p className="record-note">待确认请求可以重叠，双方时间暂未被占用。</p>
                )}
                {booking.reason && <p className="record-note">{booking.reason}</p>}
              </div>
              <div className="record-actions">
                {proposal?.to === state.viewer ? (
                  <Button variant="primary" onClick={() => onProposal(proposal)}>
                    查看申请
                  </Button>
                ) : booking.status === 'pending' && booking.owner === state.viewer ? (
                  <BookingReplyButtons booking={booking} action={action} onClose={() => {}} />
                ) : (
                  <Button onClick={() => onOpen(booking)}>
                    查看详情
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </article>
          )
        })}
        {!bookings.length && (
          <Panel>
            <Empty title="没有符合条件的预约">试试其他筛选条件，或向朋友发出新的邀约。</Empty>
          </Panel>
        )}
      </div>
    </>
  )
}
