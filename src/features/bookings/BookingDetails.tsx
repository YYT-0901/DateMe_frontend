import { ArrowRight, History, LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Activity, Booking, BookingSummary, Proposal, Snapshot } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { Badge, Button, Modal, Notice, Status } from '../../components/ui'
import { useOperation } from '../../components/useOperation'
import { useI18n } from '../../lib/i18n'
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
  const { t } = useI18n()
  const operation = useOperation()
  const reply = (accept: boolean) =>
    void operation.run(async () => {
      await action(
        '/api/bookings/reply',
        { id: booking.id, accept },
        accept ? t.bookings.replyAcceptToast : t.bookings.replyDeclineToast,
      )
      onClose()
    })
  return (
    <>
      <div className="actions">
        <Button disabled={operation.busy} onClick={() => reply(false)}>
          {t.bookings.replyDecline}
        </Button>
        <Button disabled={operation.busy} variant="primary" onClick={() => reply(true)}>
          {t.bookings.replyAccept}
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
  const { locale, t } = useI18n()
  const own = activity.owner === state.viewer
  const canModify = own && activity.readable && !activity.bookingId && Date.parse(activity.start) > now
  const requesterName =
    activity.readable && activity.bookingId
      ? activity.requesterName || person(state, activity.requester)?.name
      : undefined
  return (
    <Modal title={activity.title} description={rangeLabel(activity, zone, true, locale)} onClose={onClose}>
      {!activity.readable ? (
        <>
          <Badge>
            <LockKeyhole size={13} aria-hidden="true" />
            {activity.publishName ? t.bookings.busyOnlyName : t.bookings.busyProtected}
          </Badge>
          <Notice>{t.bookings.busyNotice}</Notice>
          <div className="dialog-actions">
            <Button variant="primary" onClick={onChooseTime}>
              {t.bookings.chooseAnotherTime}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Badge tone={activity.bookingId ? 'blue' : 'green'}>
            {activity.bookingId ? t.bookings.typeBooking : t.bookings.typePersonal}
          </Badge>
          <DetailFacts
            rows={[
              [t.bookings.factOwner, nameOf(state, activity.owner, locale)],
              ...(requesterName ? ([[t.bookings.factRequester, requesterName]] as const) : []),
              [t.bookings.factPlace, activity.place || t.bookings.factNone],
              [t.bookings.factNotes, activity.notes || t.bookings.factNone],
              [t.bookings.factTimezone, zone],
            ]}
          />
          <Notice>
            <LockKeyhole size={15} aria-hidden="true" />
            {own ? t.bookings.ownVisibilityNotice : t.bookings.grantedVisibilityNotice}
          </Notice>
          <div className="dialog-actions">
            {own ? (
              <>
                <Button onClick={onVisibility}>{t.bookings.setVisibility}</Button>
                {canModify && (
                  <>
                    <Button variant="primary" onClick={onEdit}>
                      {t.bookings.edit}
                    </Button>
                    <Button variant="danger" onClick={onDelete}>
                      {t.bookings.deleteBtn}
                    </Button>
                  </>
                )}
              </>
            ) : (
              <Button onClick={onClose}>{t.bookings.gotIt}</Button>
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
  const { locale, t } = useI18n()
  return (
    <div className="proposal-summary">
      <div>
        <small>{t.bookings.currentVersion(booking.revision)}</small>
        <strong>{rangeLabel(booking, zone, true, locale)}</strong>
      </div>
      {proposal.kind === 'change' && (
        <>
          <ArrowRight size={17} aria-hidden="true" />
          <div>
            <small>{t.bookings.proposedTime}</small>
            <strong>{rangeLabel(proposal, zone, true, locale)}</strong>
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
  const { locale, t } = useI18n()
  const operation = useOperation()
  const own = booking.owner === state.viewer
  const pending = pendingProposal(state, booking.id)
  const confirmed = booking.status === 'confirmed'
  const future = Date.parse(booking.start) > now
  return (
    <Modal
      title={booking.title}
      description={t.bookings.meetingWith(nameOf(state, otherPerson(state, booking), locale))}
      onClose={onClose}
      busy={operation.busy}
    >
      <div className="detail-hero">
        <div className="actions">
          <Status status={booking.status} />
          {booking.revision > 0 && <Badge tone="blue">{t.bookings.officialVersion(booking.revision)}</Badge>}
        </div>
        <strong>{rangeLabel(booking, zone, true, locale)}</strong>
      </div>
      <DetailFacts
        rows={[
          [t.bookings.factOwner, nameOf(state, booking.owner, locale)],
          [t.bookings.factRequester, nameOf(state, booking.requester, locale)],
          [t.bookings.factTimezone, zone],
          [t.bookings.factPlace, booking.place || t.bookings.locationTbd],
          [t.bookings.factNotes, booking.notes || t.bookings.factNoNotes],
        ]}
      />
      <Notice>
        <LockKeyhole size={15} aria-hidden="true" />
        {t.bookings.participantsAlwaysView}
      </Notice>
      {pending && (
        <>
          <Notice>
            {t.bookings.pendingProposalNotice(nameOf(state, pending.from, locale), pending.kind)}
          </Notice>
          <ProposalSummary booking={booking} proposal={pending} zone={zone} />
        </>
      )}
      {booking.reason && <Notice>{booking.reason}</Notice>}
      {confirmed && !future && <Notice>{t.bookings.startedCannotModify}</Notice>}
      <h3 className="with-icon">
        <History size={18} aria-hidden="true" />
        {t.bookings.versionHistory}
      </h3>
      {booking.versions.length ? (
        <ol className="versions">
          {[...booking.versions].reverse().map((version) => (
            <li key={version.id}>
              <div>
                <strong>v{version.number}</strong>{' '}
                {version.number === booking.revision ? t.bookings.versionCurrent : t.bookings.versionPrevious}
              </div>
              <span>
                {t.bookings.versionApprovedBy(
                  rangeLabel(version, zone, true, locale),
                  nameOf(state, version.by, locale),
                )}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{t.bookings.versionPendingHint}</p>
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
                  await action('/api/bookings/withdraw', { id: booking.id }, t.bookings.withdrawToast)
                  onClose()
                })
              }
            >
              {t.bookings.withdrawBtn}
            </Button>
          ))}
        {confirmed && own && <Button onClick={onVisibility}>{t.bookings.visibilityBtn}</Button>}
        {confirmed &&
          (pending ? (
            <Button variant="primary" onClick={() => onProposal(pending)}>
              {t.bookings.viewPendingProposal}
            </Button>
          ) : (
            <>
              <Button disabled={!future} onClick={() => onNewProposal('change')}>
                {t.bookings.requestChange}
              </Button>
              <Button disabled={!future} variant="danger" onClick={() => onNewProposal('cancel')}>
                {t.bookings.requestCancel}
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
  const { locale, t } = useI18n()
  const operation = useOperation()
  const change = proposal.kind === 'change'
  const canReply = proposal.to === state.viewer && proposal.status === 'pending'
  const reply = (accept: boolean) =>
    void operation.run(async () => {
      await action(
        '/api/proposals/reply',
        { id: proposal.id, accept },
        accept ? t.bookings.proposalApprovedToast : t.bookings.proposalDeclinedToast,
      )
      onClose()
    })
  return (
    <Modal
      title={change ? t.bookings.proposalTitleChange : t.bookings.proposalTitleCancel}
      description={`${nameOf(state, proposal.from, locale)} · ${booking.title}`}
      onClose={onClose}
      busy={operation.busy}
    >
      <Status status={proposal.status} />
      <ProposalSummary {...{ booking, proposal, zone }} />
      <DetailFacts
        rows={[
          [t.bookings.factReason, proposal.reason || t.bookings.factNoReason],
          [t.bookings.factBaseVersion, `v${proposal.base}`],
        ]}
      />
      {proposal.status === 'pending' && <Notice>{t.bookings.proposalPendingNotice}</Notice>}
      {operation.error && <Notice error>{operation.error}</Notice>}
      <div className="dialog-actions">
        <Button onClick={onBack} disabled={operation.busy}>
          {t.bookings.backToBooking}
        </Button>
        {canReply && (
          <>
            <Button disabled={operation.busy} onClick={() => reply(false)}>
              {t.bookings.declineProposal}
            </Button>
            <Button
              disabled={operation.busy}
              variant={change ? 'primary' : 'danger'}
              onClick={() => reply(true)}
            >
              {change ? t.bookings.approveChange : t.bookings.approveCancel}
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
