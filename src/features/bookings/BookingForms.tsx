import { Clock3, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import type { Activity, Booking, Range, Snapshot, Visibility } from '../../api/types'
import type { Action } from '../../app/useWorkspace'
import { HoursFields } from '../../components/HoursFields'
import { Button, Field, Form, Modal, Notice } from '../../components/ui'
import { fieldValue } from '../../lib/forms'
import { useOperation } from '../../components/useOperation'
import { InputError } from '../../lib/copy'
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
  const [startDay, setDay] = useState(day)
  const [startTime, setTime] = useState(time)
  const [length, setLength] = useState(String(hours))
  let preview: string
  try {
    const range =
      original && startDay === day && startTime === time && Number(length) === hours
        ? original
        : rangeFromLocal(startDay, startTime, Number(length), zone)
    const end = zonedParts(range.end, zone)
    preview = `结束时间 · ${dayLabel(end.day)} ${end.time} · ${zoneLabel(zone)}`
  } catch (error) {
    preview = error instanceof InputError ? error.message : '请选择有效的日期、开始时间和时长。'
  }
  return (
    <>
      <Field label="日期">
        <input
          name="day"
          type="date"
          value={startDay}
          onChange={(event) => setDay(event.target.value)}
          required
        />
      </Field>
      <div className="field-row">
        <Field label="开始时间">
          <input
            name="time"
            type="time"
            value={startTime}
            onChange={(event) => setTime(event.target.value)}
            required
          />
        </Field>
        <Field label="时长（小时）">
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
  const friends = friendsOf(state)
  return (
    <>
      <div className="form-group" role="group" aria-label="活动详情权限">
        <h3>活动详情权限</h3>
        <Notice>
          <LockKeyhole size={15} aria-hidden="true" />
          {item.requester ? '你和这次预约人始终可以查看详情。' : '你始终可以查看详情。好友默认只能看到忙闲。'}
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
            {person.id === item.requester && ' · 预约人（必需）'}
          </label>
        ))}
        {!friends.length && <p className="muted">暂无可授权的好友。</p>}
      </div>
      <label className="checkbox">
        <input name="publishName" type="checkbox" defaultChecked={item.publishName} />
        向所有好友公开活动名称
      </label>
      <Field label="公开名称" hint="地点和备注仍需单独授权。">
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
  return (
    <div className="dialog-actions">
      <Button onClick={onClose}>取消</Button>
      <Button type="submit" variant={danger ? 'danger' : 'primary'}>
        {busy ? '处理中…' : submit}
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
  const booking = type === 'booking'
  const friends = friendsOf(state)
  const initial = activity ? zonedParts(activity.start, zone) : nextSlot(now, zone)
  const initialHours = activity ? duration(activity) : 1
  const operation = useOperation()
  const [clientKey] = useState(() => (booking ? crypto.randomUUID() : ''))

  function submit(data: FormData) {
    void operation.run(async () => {
      const title = fieldValue(data, 'title').trim()
      if (!title) throw new InputError('请填写名称。')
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
          '预约请求已提交，等待对方确认。',
        )
      else if (activity) {
        await action(
          '/api/activities/update',
          { id: activity.id, ...fields },
          '活动已更新。',
          weekFor(selectedDay),
        )
      } else {
        const visibility = visibilityPayload(data)
        await action(
          '/api/activities',
          { ...fields, ...visibility, publicName: visibility.publicName || title },
          '活动已加入你的日程。',
          weekFor(selectedDay),
        )
      }
      onSaved()
    })
  }

  return (
    <Modal
      title={booking ? '发起预约' : activity ? '编辑活动' : '新增活动'}
      description={
        booking
          ? '对方确认后，才会占用你们双方的时间。'
          : activity
            ? '修改活动名称、时间、地点或备注。'
            : '添加自己的日程，并决定哪些好友可以查看详情。'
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
          <Field label="想约哪位朋友">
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
        <Field label={booking ? '一起做点什么' : '活动名称'}>
          <input name="title" defaultValue={activity?.title} required />
        </Field>
        <RangeFields
          day={day || initial.day}
          time={time || initial.time}
          hours={initialHours}
          zone={zone}
          original={activity}
        />
        <Field label="地点 · 可选">
          <input name="place" defaultValue={activity?.place} />
        </Field>
        <Field label={booking ? '想和 TA 说的话 · 可选' : '私人备注 · 可选'}>
          <textarea name="notes" rows={3} defaultValue={activity?.notes} />
        </Field>
        {!booking && !activity && (
          <VisibilityFields
            state={state}
            item={{ publishName: state.preferences[state.viewer]?.visibility === 'public-name' }}
          />
        )}
        <FormActions
          submit={booking ? '发送预约请求' : activity ? '保存修改' : '保存自建活动'}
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
  const operation = useOperation()
  return (
    <Modal title="删除自建活动" description={activity.title} onClose={onClose} busy={operation.busy}>
      <Form
        busy={operation.busy}
        error={operation.error}
        onSubmit={() =>
          void operation.run(async () => {
            await action('/api/activities/delete', { id: activity.id }, '活动已删除。')
            onDeleted()
          })
        }
      >
        <p>删除后，此活动将从日历中移除，并释放它占用的时间。删除后无法恢复。</p>
        <FormActions submit="确认删除" onClose={onClose} busy={operation.busy} danger />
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
  const operation = useOperation()
  return (
    <Modal title="活动可见性" description={item.title} onClose={onClose} busy={operation.busy}>
      <Form
        id="visibility-form"
        busy={operation.busy}
        error={operation.error}
        onSubmit={(data) =>
          void operation.run(async () => {
            await action(
              '/api/activities/visibility',
              { id, ...visibilityPayload(data) },
              '活动可见性已更新。',
            )
            onClose()
          })
        }
      >
        <VisibilityFields state={state} item={item} />
        <FormActions submit="保存可见性" onClose={onClose} busy={operation.busy} />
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
  const operation = useOperation()
  const change = kind === 'change'
  const local = zonedParts(booking.start, zone)
  return (
    <Modal
      title={change ? '申请改期' : '申请取消'}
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
              '申请已保存，等待对方处理。',
            )
            onClose()
          })
        }
      >
        <Notice>
          正式版本 v{booking.revision} · {rangeLabel(booking, zone, true)}
        </Notice>
        {change && <RangeFields day={local.day} time={local.time} hours={duration(booking)} zone={zone} />}
        <Field label="和对方说说原因 · 可选">
          <textarea name="reason" rows={3} />
        </Field>
        <Notice>
          <LockKeyhole size={15} aria-hidden="true" />
          对方同意之前，原预约和时间占用保持不变。
        </Notice>
        <FormActions
          submit={change ? '发送修改申请' : '发送取消申请'}
          danger={!change}
          onClose={onClose}
          busy={operation.busy}
        />
      </Form>
    </Modal>
  )
}

export function AvailabilityForm({ state, zone, now, action, onClose }: ScheduleForm) {
  const [day, setDay] = useState(() => addDays(zonedParts(now, zone).day, 1))
  const operation = useOperation()
  const prefs = state.preferences[state.viewer]
  const rule = prefs?.dateOverrides.find((item) => item.day === day)
  const hours = rule?.mode === 'custom' ? rule : prefs?.defaultAvailability
  const closed = rule ? rule.mode === 'closed' : prefs?.defaultAvailability.enabled === false
  return (
    <Modal
      title="开放时间"
      description="所选日期的设置优先于每天的默认预约时间。"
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
              '当天开放设置已保存。',
            )
            onClose()
          })
        }
      >
        <Field label={`日期 · ${zoneLabel(zone)}`}>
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
            当天不开放预约时间
          </label>
        </div>
        <FormActions submit="保存当天设置" onClose={onClose} busy={operation.busy} />
      </Form>
    </Modal>
  )
}
