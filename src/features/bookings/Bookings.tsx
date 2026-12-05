import { ArrowRight, Clock3, MapPin, Plus } from 'lucide-react'
import { useState } from 'react'
import type { BookingSummary, Proposal, Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { Avatar, Badge, Button, Choices, Empty, PageHeading, Panel, Status } from '../../components/ui'
import { statusLabel } from '../../lib/copy'
import { useI18n } from '../../lib/i18n'
import { isParticipant, nameOf, otherPerson, pendingCount, pendingProposal } from '../../lib/snapshot'
import { monthTileLabel, rangeLabel, zoneLabel, zonedParts } from '../../lib/time'
import { BookingReplyButtons } from './BookingDetails'

export type BookingView = 'inbox' | 'sent' | 'received' | 'all'
const statuses = ['pending', 'confirmed', 'rejected', 'withdrawn', 'cancelled', 'expired'] as const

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
  const { locale, t } = useI18n()
  const requestTypes = {
    booking: { label: t.bookings.kindBooking, tone: 'green' },
    change: { label: t.bookings.kindChange, tone: 'blue' },
    cancel: { label: t.bookings.kindCancel, tone: 'red' },
  } as const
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
      <PageHeading title={t.bookings.title} description={t.bookings.description}>
        <Button variant="primary" onClick={onCreate}>
          <Plus size={18} aria-hidden="true" />
          {t.bookings.createBtn}
        </Button>
      </PageHeading>
      <Panel className="filter-panel">
        <Choices
          label={t.bookings.categoryLabel}
          value={view}
          onChange={(next) => {
            setFilter('all')
            setView(next)
          }}
          options={[
            ['inbox', t.bookings.tabInbox(pending)],
            ['sent', t.bookings.tabSent],
            ['received', t.bookings.tabReceived],
            ['all', t.bookings.tabAll],
          ]}
        />
        <div className="filter-bar">
          <span>{t.bookings.countSummary(bookings.length, zoneLabel(zone, locale))}</span>
          <label>
            {t.bookings.statusFilterLabel}{' '}
            <select
              aria-label={t.bookings.statusFilterAria}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="all">{t.bookings.allStatuses}</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status, locale)}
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
          const other = nameOf(state, otherPerson(state, booking), locale)
          return (
            <article
              className="panel booking-card"
              key={booking.id}
              data-booking={booking.id}
              data-request-kind={requestKind}
            >
              <div className="date-tile">
                <small>{monthTileLabel(date, locale)}</small>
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
                    {other} · {booking.owner === state.viewer ? t.bookings.theyBookedMe : t.bookings.iBookedThem}
                  </span>
                  <span>
                    <Clock3 size={15} aria-hidden="true" />
                    {rangeLabel(booking, zone, true, locale)}
                  </span>
                  <span>
                    <MapPin size={15} aria-hidden="true" />
                    {booking.place || t.bookings.locationTbd}
                  </span>
                </div>
                {proposal && (
                  <p className="record-note">
                    {t.bookings.proposalNote(requestTypes[proposal.kind].label, proposal.to === state.viewer)}
                  </p>
                )}
                {!proposal && booking.status === 'pending' && (
                  <p className="record-note">{t.bookings.pendingOverlapNote}</p>
                )}
                {booking.reason && <p className="record-note">{booking.reason}</p>}
              </div>
              <div className="record-actions">
                {proposal?.to === state.viewer ? (
                  <Button variant="primary" onClick={() => onProposal(proposal)}>
                    {t.bookings.reviewProposal}
                  </Button>
                ) : booking.status === 'pending' && booking.owner === state.viewer ? (
                  <BookingReplyButtons booking={booking} action={action} onClose={() => {}} />
                ) : (
                  <Button onClick={() => onOpen(booking)}>
                    {t.bookings.viewDetails}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </article>
          )
        })}
        {!bookings.length && (
          <Panel>
            <Empty title={t.bookings.emptyTitle}>{t.bookings.emptyDesc}</Empty>
          </Panel>
        )}
      </div>
    </>
  )
}
