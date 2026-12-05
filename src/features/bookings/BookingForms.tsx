import { Clock3, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import type { Activity, Booking, Range, Snapshot, Visibility } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { HoursFields } from '../../components/HoursFields'
import { Button, Field, Form, Modal, Notice } from '../../components/ui'
import { fieldValue } from '../../lib/forms'
import { useOperation } from '../../components/useOperation'
import { InputError } from '../../lib/copy'
import { useI18n } from '../../lib/i18n'
import { friendsOf } from '../../lib/snapshot'
import {
  addDays,
  dayLabel,
  duration,
  nextSlot,
  rangeFromLocal,
  rangeLabel,
  weekFor,
  zoneLabel,
  zonedParts,
} from '../../lib/time'

type ModalForm = { action: Action; onClose: () => void }
type ScheduleForm = ModalForm & { state: Snapshot; zone: string; now: number }
type ReadableActivity = Extract<Activity, { readable: true }>

function RangeFields({
  day,
  time,
  hours,
  zone,
  original,
}: {
  day: string
  time: string
  hours: number
  zone: string
  original?: Range
}) {
  const { locale, t } = useI18n()
  const [startDay, setDay] = useState(day)
  const [startTime, setTime] = useState(time)
  const [length, setLength] = useState(String(hours))
  let preview: string
  try {
    const range =
      original && startDay === day && startTime === time && Number(length) === hours
        ? original
        : rangeFromLocal(startDay, startTime, Number(length), zone, locale)
    const end = zonedParts(range.end, zone)
    preview = t.forms.endPreview(dayLabel(end.day, locale), end.time, zoneLabel(zone, locale))
  } catch (error) {
    preview = error instanceof InputError ? error.message : t.forms.invalidRangeFallback
  }
  return (
    <>
      <Field label={t.forms.date}>
        <input
          name="day"
          type="date"
          value={startDay}
          onChange={(event) => setDay(event.target.value)}
          required
        />
      </Field>
      <div className="field-row">
        <Field label={t.forms.startTime}>
          <input
            name="time"
            type="time"
            value={startTime}
            onChange={(event) => setTime(event.target.value)}
            required
          />
        </Field>
        <Field label={t.forms.durationHours}>
          <input
            name="duration"
            type="number"
            min={1}
            step={1}
            value={length}
            onChange={(event) => setLength(event.target.value)}
            required
          />
        </Field>
      </div>
      <Notice>
        <Clock3 size={16} aria-hidden="true" />
        {preview}
      </Notice>
    </>
  )
}

const collectRange = (data: FormData, zone: string) =>
  rangeFromLocal(
    fieldValue(data, 'day'),
    fieldValue(data, 'time'),
    Number(fieldValue(data, 'duration')),
    zone,
  )

function VisibilityFields({ state, item }: { state: Snapshot; item: Visibility }) {
  const { t } = useI18n()
  const friends = friendsOf(state)
  return (
    <>
      <div className="form-group" role="group" aria-label={t.forms.visibilityGroupAria}>
        <h3>{t.forms.visibilityHeading}</h3>
        <Notice>
          <LockKeyhole size={15} aria-hidden="true" />
          {item.requester ? t.forms.visibilityBookingNotice : t.forms.visibilityPersonalNotice}
        </Notice>
        {friends.map((person) => (
          <label key={person.id} className="checkbox">
            <input
              name="detailUsers"
              type="checkbox"
              value={person.id}
              defaultChecked={person.id === item.requester || item.detailUsers?.includes(person.id)}
              disabled={person.id === item.requester}
            />
            {person.name}
            {person.id === item.requester && t.forms.requesterRequired}
          </label>
        ))}
        {!friends.length && <p className="muted">{t.forms.noFriendsToShare}</p>}
      </div>
      <label className="checkbox">
        <input name="publishName" type="checkbox" defaultChecked={item.publishName} />
        {t.forms.publishNameCheck}
      </label>
      <Field label={t.forms.publicNameField} hint={t.forms.publicNameHint}>
        <input name="publicName" defaultValue={item.publicName} />
      </Field>
    </>
  )
}

function visibilityPayload(data: FormData) {
  return {
    detailUsers: data.getAll('detailUsers').map(String),
    publishName: data.has('publishName'),
    publicName: fieldValue(data, 'publicName').trim(),
  }
}

function FormActions({
  submit,
  onClose,
  danger = false,
  busy,
}: {
  submit: string
  onClose: () => void
  danger?: boolean
  busy: boolean
}) {
  const { t } = useI18n()
  return (
    <div className="dialog-actions">
      <Button onClick={onClose}>{t.app.cancel}</Button>
      <Button type="submit" variant={danger ? 'danger' : 'primary'}>
        {busy ? t.app.working : submit}
      </Button>
    </div>
  )
}

export function EventForm({
  type,
  state,
  zone,
  now,
  owner,
  day,
  time,
  activity,
  action,
  onClose,
  onSaved,
}: ScheduleForm & {
  type: 'booking' | 'activity'
  owner?: string
  day?: string
  time?: string
  activity?: ReadableActivity
  onSaved: () => void
}) {
  const { t } = useI18n()
  const booking = type === 'booking'
  const friends = friendsOf(state)
  const initial = activity ? zonedParts(activity.start, zone) : nextSlot(now, zone)
  const initialHours = activity ? duration(activity) : 1
  const operation = useOperation()
  const [clientKey] = useState(() => (booking ? crypto.randomUUID() : ''))

  function submit(data: FormData) {
    void operation.run(async () => {
      const title = fieldValue(data, 'title').trim()
      if (!title) throw new InputError(t.forms.missingTitle)
      const selectedDay = fieldValue(data, 'day')
      const sameTime =
        activity &&
        selectedDay === initial.day &&
        fieldValue(data, 'time') === initial.time &&
        Number(fieldValue(data, 'duration')) === initialHours
      const range = sameTime ? { start: activity.start, end: activity.end } : collectRange(data, zone)
      const fields = {
        ...range,
        title,
        place: fieldValue(data, 'place').trim(),
        notes: fieldValue(data, 'notes').trim(),
      }
      if (booking)
        await action(
          '/api/bookings',
          { ...fields, owner: fieldValue(data, 'owner'), clientKey },
          t.forms.bookingCreatedToast,
        )
      else if (activity) {
        await action(
          '/api/activities/update',
          { id: activity.id, ...fields },
          t.forms.activityUpdatedToast,
          weekFor(selectedDay),
        )
      } else {
        const visibility = visibilityPayload(data)
        await action(
          '/api/activities',
          { ...fields, ...visibility, publicName: visibility.publicName || title },
          t.forms.activityCreatedToast,
          weekFor(selectedDay),
        )
      }
      onSaved()
    })
  }

  return (
    <Modal
      title={booking ? t.forms.eventTitleBooking : activity ? t.forms.eventTitleEdit : t.forms.eventTitleCreate}
      description={
        booking ? t.forms.eventDescBooking : activity ? t.forms.eventDescEdit : t.forms.eventDescCreate
      }
      onClose={onClose}
      busy={operation.busy}
    >
      <Form
        id={booking ? 'booking-form' : 'self-form'}
        onSubmit={submit}
        busy={operation.busy}
        error={operation.error}
      >
        {booking && (
          <Field label={t.forms.chooseFriend}>
            <select
              name="owner"
              defaultValue={friends.some((person) => person.id === owner) ? owner : friends[0]?.id}
              required
            >
              {friends.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={booking ? t.forms.bookingTitleField : t.forms.activityTitleField}>
          <input name="title" defaultValue={activity?.title} required />
        </Field>
        <RangeFields
          day={day || initial.day}
          time={time || initial.time}
          hours={initialHours}
          zone={zone}
          original={activity}
        />
        <Field label={t.forms.placeOptional}>
          <input name="place" defaultValue={activity?.place} />
        </Field>
        <Field label={booking ? t.forms.notesBookingOptional : t.forms.notesPersonalOptional}>
          <textarea name="notes" rows={3} defaultValue={activity?.notes} />
        </Field>
        {!booking && !activity && (
          <VisibilityFields
            state={state}
            item={{ publishName: state.preferences[state.viewer]?.visibility === 'public-name' }}
          />
        )}
        <FormActions
          submit={booking ? t.forms.submitBooking : activity ? t.forms.submitEdit : t.forms.submitCreate}
          onClose={onClose}
          busy={operation.busy}
        />
      </Form>
    </Modal>
  )
}

export function DeleteActivityForm({
  activity,
  action,
  onClose,
  onDeleted,
}: ModalForm & { activity: ReadableActivity; onDeleted: () => void }) {
  const { t } = useI18n()
  const operation = useOperation()
  return (
    <Modal title={t.forms.deleteTitle} description={activity.title} onClose={onClose} busy={operation.busy}>
      <Form
        busy={operation.busy}
        error={operation.error}
        onSubmit={() =>
          void operation.run(async () => {
            await action('/api/activities/delete', { id: activity.id }, t.forms.activityDeletedToast)
            onDeleted()
          })
        }
      >
        <p>{t.forms.deleteWarning}</p>
        <FormActions submit={t.forms.confirmDelete} onClose={onClose} busy={operation.busy} danger />
      </Form>
    </Modal>
  )
}

export function VisibilityForm({
  state,
  item,
  id,
  action,
  onClose,
}: ModalForm & { state: Snapshot; item: Booking | ReadableActivity; id: string }) {
  const { t } = useI18n()
  const operation = useOperation()
  return (
    <Modal
      title={t.forms.visibilityModalTitle}
      description={item.title}
      onClose={onClose}
      busy={operation.busy}
    >
      <Form
        id="visibility-form"
        busy={operation.busy}
        error={operation.error}
        onSubmit={(data) =>
          void operation.run(async () => {
            await action(
              '/api/activities/visibility',
              { id, ...visibilityPayload(data) },
              t.forms.visibilitySavedToast,
            )
            onClose()
          })
        }
      >
        <VisibilityFields state={state} item={item} />
        <FormActions submit={t.forms.saveVisibility} onClose={onClose} busy={operation.busy} />
      </Form>
    </Modal>
  )
}

export function ProposalForm({
  booking,
  kind,
  zone,
  action,
  onClose,
}: ModalForm & { booking: Booking; kind: 'cancel' | 'change'; zone: string }) {
  const { locale, t } = useI18n()
  const operation = useOperation()
  const change = kind === 'change'
  const local = zonedParts(booking.start, zone)
  return (
    <Modal
      title={change ? t.forms.proposalModalChange : t.forms.proposalModalCancel}
      description={booking.title}
      onClose={onClose}
      busy={operation.busy}
    >
      <Form
        id="proposal-form"
        busy={operation.busy}
        error={operation.error}
        onSubmit={(data) =>
          void operation.run(async () => {
            const range = change ? collectRange(data, zone) : {}
            await action(
              '/api/proposals',
              { booking: booking.id, kind, reason: fieldValue(data, 'reason').trim(), ...range },
              t.forms.proposalSavedToast,
            )
            onClose()
          })
        }
      >
        <Notice>{t.forms.versionSummary(booking.revision, rangeLabel(booking, zone, true, locale))}</Notice>
        {change && <RangeFields day={local.day} time={local.time} hours={duration(booking)} zone={zone} />}
        <Field label={t.forms.proposalReasonOptional}>
          <textarea name="reason" rows={3} />
        </Field>
        <Notice>
          <LockKeyhole size={15} aria-hidden="true" />
          {t.forms.proposalUnchangedNotice}
        </Notice>
        <FormActions
          submit={change ? t.forms.sendChangeProposal : t.forms.sendCancelProposal}
          danger={!change}
          onClose={onClose}
          busy={operation.busy}
        />
      </Form>
    </Modal>
  )
}

export function AvailabilityForm({ state, zone, now, action, onClose }: ScheduleForm) {
  const { locale, t } = useI18n()
  const [day, setDay] = useState(() => addDays(zonedParts(now, zone).day, 1))
  const operation = useOperation()
  const prefs = state.preferences[state.viewer]
  const rule = prefs?.dateOverrides.find((item) => item.day === day)
  const hours = rule?.mode === 'custom' ? rule : prefs?.defaultAvailability
  const closed = rule ? rule.mode === 'closed' : prefs?.defaultAvailability.enabled === false
  return (
    <Modal
      title={t.forms.availabilityTitle}
      description={t.forms.availabilityDesc}
      onClose={onClose}
      busy={operation.busy}
    >
      <Form
        id="availability-form"
        busy={operation.busy}
        error={operation.error}
        onSubmit={(data) =>
          void operation.run(async () => {
            const closed = data.has('dayClosed')
            await action(
              '/api/availability',
              {
                day,
                mode: closed ? 'closed' : 'custom',
                start: closed ? '' : fieldValue(data, 'start'),
                end: closed ? '' : fieldValue(data, 'end'),
              },
              t.forms.dayAvailabilitySavedToast,
            )
            onClose()
          })
        }
      >
        <Field label={t.forms.dateWithZone(zoneLabel(zone, locale))}>
          <input
            type="date"
            name="day"
            value={day}
            required
            onChange={(event) => setDay(event.target.value)}
          />
        </Field>
        <div className="form-group" key={day}>
          <HoursFields start={hours?.start || '09:00'} end={hours?.end || '21:00'} />
          <label className="checkbox">
            <input type="checkbox" name="dayClosed" defaultChecked={closed} />
            {t.forms.dayClosedCheck}
          </label>
        </div>
        <FormActions submit={t.forms.saveDaySettings} onClose={onClose} busy={operation.busy} />
      </Form>
    </Modal>
  )
}
