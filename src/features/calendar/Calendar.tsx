import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Globe2,
  List,
  LockKeyhole,
  Plus,
  UsersRound,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Activity, Booking, Snapshot } from '../../api/types'
import {
  Avatar,
  Badge,
  Button,
  Choices,
  Empty,
  Notice,
  PageHeading,
  Panel,
  PanelBar,
} from '../../components/ui'
import { availableFor, friendsOf, nameOf } from '../../lib/snapshot'
import {
  addDays,
  dayLabel,
  localInstant,
  pad,
  rangeLabel,
  weekdays,
  weekFor,
  zoneLabel,
  zonedParts,
} from '../../lib/time'

type CalendarProps = {
  state: Snapshot
  zone: string
  now: number
  target: string
  busy: boolean
  onWeek: (week: string) => void
  onTarget: (id: string) => void
  onActivity: (activity: Activity) => void
  onSlot: (day?: string, time?: string) => void
  onAvailability: () => void
  onBooking: (booking: Booking) => void
}

const hours = Array.from({ length: 24 }, (_, hour) => hour)
const hourHeight = 48

function eventsFor(activities: Activity[], day: string, zone: string) {
  return activities
    .flatMap((activity) => {
      const start = zonedParts(activity.start, zone)
      const end = zonedParts(activity.end, zone)
      if (start.day > day || end.day < day || (end.day === day && end.hour === 0)) return []
      return [{ activity, top: start.day === day ? start.hour : 0, bottom: end.day === day ? end.hour : 24 }]
    })
    .sort((a, b) => a.top - b.top)
}

function placeEvents(entries: ReturnType<typeof eventsFor>) {
  const columns: number[] = []
  return entries
    .map((entry) => {
      const free = columns.findIndex((end) => end <= entry.top)
      const column = free < 0 ? columns.length : free
      columns[column] = Math.max(entry.bottom, entry.top + 0.5)
      return { ...entry, column }
    })
    .map((entry) => ({ ...entry, columns: columns.length }))
}

function EventStatus({ activity }: { activity: Activity }) {
  return activity.readable ? (
    <Badge tone={activity.bookingId ? 'blue' : 'green'}>{activity.bookingId ? '已确认' : '自建'}</Badge>
  ) : (
    <Badge>
      <LockKeyhole size={12} aria-hidden="true" />
      忙碌
    </Badge>
  )
}

function WeekGrid({
  days,
  activities,
  zone,
  now,
  state,
  target,
  onActivity,
  onSlot,
}: Pick<CalendarProps, 'state' | 'zone' | 'now' | 'target' | 'onActivity' | 'onSlot'> & {
  days: string[]
  activities: Activity[]
}) {
  const pane = useRef<HTMLDivElement>(null)
  const local = zonedParts(now, zone)
  const self = target === state.viewer
  useEffect(() => {
    if (pane.current) pane.current.scrollTop = hourHeight * 8
  }, [target])
  const offset = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' })
    .formatToParts(now)
    .find((part) => part.type === 'timeZoneName')?.value

  return (
    <div className="week-scroll" ref={pane} tabIndex={0} role="region" aria-label="按小时浏览一周日程">
      <div className="week-grid">
        <div className="week-heading week-offset">{offset}</div>
        {days.map((day, index) => (
          <div className={`week-heading${day === local.day ? ' is-today' : ''}`} key={day}>
            <span>周{weekdays[index]}</span>
            <strong>{Number(day.slice(8))}</strong>
          </div>
        ))}
        <div className="time-gutter">
          {hours.map((hour) => (
            <span key={hour}>{pad(hour)}:00</span>
          ))}
        </div>
        {days.map((day) => (
          <div className={`day-column${day === local.day ? ' is-today' : ''}`} key={day}>
            {hours.map((hour) => {
              const time = `${pad(hour)}:00`
              let enabled = false
              try {
                const start = localInstant(day, time, zone)
                const end = start + 3_600_000
                const free = !activities.some(
                  (item) => Date.parse(item.start) < end && start < Date.parse(item.end),
                )
                enabled = start > now && free && (self || availableFor(state, target, start, end))
              } catch {
                /* A DST gap or fold has no selectable local slot. */
              }
              return (
                <button
                  type="button"
                  className="calendar-slot"
                  key={hour}
                  disabled={!enabled}
                  onClick={() => onSlot(day, time)}
                  aria-label={`${day} ${time} ${self ? '添加活动' : '发起预约'}`}
                >
                  <Plus size={15} aria-hidden="true" />
                </button>
              )
            })}
            {placeEvents(eventsFor(activities, day, zone)).map(
              ({ activity, top, bottom, column, columns }) => (
                <button
                  key={activity.id}
                  type="button"
                  className={`calendar-event ${!activity.readable ? 'calendar-event--busy' : activity.bookingId ? 'calendar-event--booking' : ''}`}
                  style={{
                    top: top * hourHeight + 2,
                    height: Math.max(24, (bottom - top) * hourHeight - 4),
                    insetInlineStart: `calc(${(column * 100) / columns}% + 3px)`,
                    width: `calc(${100 / columns}% - 6px)`,
                  }}
                  onClick={() => onActivity(activity)}
                  aria-label={`${activity.title} ${rangeLabel(activity, zone)}`}
                >
                  <strong>
                    {!activity.readable && <LockKeyhole size={12} aria-hidden="true" />}
                    {activity.title}
                  </strong>
                  <span>{rangeLabel(activity, zone)}</span>
                </button>
              ),
            )}
            {day === local.day && <i className="now-line" style={{ top: local.hour * hourHeight }} />}
          </div>
        ))}
      </div>
    </div>
  )
}

function Agenda({
  days,
  activities,
  zone,
  today,
  onActivity,
  onSlot,
}: Pick<CalendarProps, 'zone' | 'onActivity' | 'onSlot'> & {
  days: string[]
  activities: Activity[]
  today: string
}) {
  const [showPast, setShowPast] = useState(false)
  const hidePast = days.includes(today) && days.some((day) => day < today)
  const visible = hidePast && !showPast ? days.filter((day) => day >= today) : days
  return (
    <div className="agenda">
      {hidePast && (
        <div className="agenda-toolbar">
          <Button variant="quiet" onClick={() => setShowPast(!showPast)}>
            {showPast ? '收起已过日期' : '显示本周已过日期'}
          </Button>
        </div>
      )}
      {visible.map((day) => {
        const events = eventsFor(activities, day, zone)
        return (
          <section className="agenda-day" key={day}>
            <h3>
              周{weekdays[days.indexOf(day)]} · {dayLabel(day)}{' '}
              {day === today && <Badge tone="amber">今天</Badge>}
            </h3>
            {events.map(({ activity }) => (
              <button key={activity.id} className="agenda-event" onClick={() => onActivity(activity)}>
                <span className="mono">{rangeLabel(activity, zone)}</span>
                <strong>{activity.title}</strong>
                <EventStatus activity={activity} />
              </button>
            ))}
            {!events.length && <p className="muted">这一天没有活动。</p>}
            {day >= today && (
              <Button
                className="agenda-add"
                variant="quiet"
                onClick={() => onSlot(day)}
                aria-label={`${day}选择时间`}
              >
                <Plus size={14} aria-hidden="true" />
                选择时间
              </Button>
            )}
          </section>
        )
      })}
    </div>
  )
}

function MiniCalendar({
  week,
  today,
  busy,
  onWeek,
}: {
  week: string
  today: string
  busy: boolean
  onWeek: CalendarProps['onWeek']
}) {
  const [year, month] = week.split('-').map(Number)
  const offset = (new Date(`${week.slice(0, 7)}-01T12:00:00Z`).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return (
    <Panel className="rail-panel">
      <PanelBar aside={<CalendarDays size={16} aria-hidden="true" />}>
        {year} 年 {month} 月
      </PanelBar>
      <div className="mini-grid">
        {weekdays.map((day) => (
          <span key={day}>{day}</span>
        ))}
        {Array.from({ length: offset }, (_, index) => (
          <span key={`blank-${index}`} />
        ))}
        {Array.from({ length: days }, (_, index) => {
          const day = `${week.slice(0, 7)}-${pad(index + 1)}`
          return (
            <button
              disabled={busy}
              type="button"
              key={day}
              className={
                day === today ? 'mini-today' : day >= week && day <= addDays(week, 6) ? 'mini-week' : ''
              }
              aria-label={`查看 ${day} 这一周`}
              aria-current={day === today ? 'date' : undefined}
              onClick={() => onWeek(weekFor(day))}
            >
              {index + 1}
            </button>
          )
        })}
      </div>
    </Panel>
  )
}

export function Calendar({
  state,
  zone,
  now,
  target,
  busy,
  onWeek,
  onTarget,
  onActivity,
  onSlot,
  onAvailability,
  onBooking,
}: CalendarProps) {
  const [mode, setMode] = useState<'week' | 'agenda'>(() =>
    matchMedia('(max-width: 700px)').matches ? 'agenda' : 'week',
  )
  const self = target === state.viewer
  const today = zonedParts(now, zone).day
  const week = state.week
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))
  const heading = self ? '我的日程' : `${nameOf(state, target)}的日历`
  const activities = state.calendars[target] ?? []
  const friends = friendsOf(state)
  const upcoming = state.bookings
    .filter((booking) => booking.status === 'confirmed' && Date.parse(booking.start) > now)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  return (
    <>
      <PageHeading
        title={heading}
        description={self ? '把时间留给自己，也留给想见的人。' : '好友的忙闲和已授权的活动会显示在这里。'}
      >
        {self ? (
          <Button onClick={onAvailability}>
            <Clock3 size={17} aria-hidden="true" />
            开放时间
          </Button>
        ) : (
          <Button onClick={() => onTarget(state.viewer)}>回到我的日程</Button>
        )}
        <Button variant="primary" onClick={() => onSlot()}>
          <Plus size={18} aria-hidden="true" />
          {self ? '新增活动' : '预约TA'}
        </Button>
      </PageHeading>
      <div className="calendar-layout">
        <Panel className="calendar-panel">
          <PanelBar
            aside={
              <span className="with-icon">
                <Globe2 size={15} aria-hidden="true" />
                {zoneLabel(zone)}
              </span>
            }
          >
            日历
          </PanelBar>
          <div className="calendar-controls">
            <div className="week-controls">
              <Button
                className="icon-button"
                aria-label="上一周"
                onClick={() => onWeek(addDays(week, -7))}
                disabled={busy}
              >
                <ChevronLeft size={20} />
              </Button>
              <Button
                className="icon-button"
                aria-label="下一周"
                onClick={() => onWeek(addDays(week, 7))}
                disabled={busy}
              >
                <ChevronRight size={20} />
              </Button>
              <Button onClick={() => onWeek(weekFor(today))} disabled={busy}>
                今天
              </Button>
              <strong>
                {dayLabel(week)} – {dayLabel(days[6])}
              </strong>
            </div>
            <Choices
              label="日历视图"
              value={mode}
              onChange={setMode}
              options={[
                [
                  'week',
                  <>
                    <CalendarDays size={15} aria-hidden="true" />
                    周视图
                  </>,
                ],
                [
                  'agenda',
                  <>
                    <List size={15} aria-hidden="true" />
                    列表
                  </>,
                ],
              ]}
            />
          </div>
          {!self && (
            <Notice>
              <LockKeyhole size={15} aria-hidden="true" />
              忙碌时段无法预约，详细信息按每条活动单独授权。
            </Notice>
          )}
          {mode === 'week' ? (
            <WeekGrid {...{ days, activities, zone, now, state, target, onActivity, onSlot }} />
          ) : (
            <Agenda {...{ days, activities, zone, today, onActivity, onSlot }} />
          )}
          <div className="calendar-legend">
            <Badge tone="green">自建活动</Badge>
            <Badge tone="blue">已确认预约</Badge>
            <Badge>
              <LockKeyhole size={12} aria-hidden="true" />
              忙碌 · 详情受保护
            </Badge>
          </div>
        </Panel>
        <aside className="calendar-rail" aria-label="日历与即将到来的预约">
          <MiniCalendar {...{ week, today, busy, onWeek }} />
          <Panel className="rail-panel">
            <PanelBar aside={<UsersRound size={17} aria-hidden="true" />}>日历成员</PanelBar>
            <div className="rail-items">
              {[state.people.find((person) => person.id === state.viewer), ...friends].map(
                (person) =>
                  person && (
                    <button
                      className="rail-row"
                      type="button"
                      key={person.id}
                      aria-pressed={target === person.id}
                      onClick={() => onTarget(person.id)}
                    >
                      <Avatar name={person.name} />
                      <span>{person.id === state.viewer ? '我的日程' : person.name}</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  ),
              )}
            </div>
          </Panel>
          {self && (
            <Panel className="rail-panel">
              <PanelBar aside={<Clock3 size={16} aria-hidden="true" />}>下一次见面</PanelBar>
              {upcoming[0] ? (
                <button className="rail-row rail-booking" onClick={() => onBooking(upcoming[0])}>
                  <span>
                    <strong>{upcoming[0].title}</strong>
                    <small>{rangeLabel(upcoming[0], zone, true)}</small>
                  </span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <Empty title="暂无已确认预约" />
              )}
            </Panel>
          )}
        </aside>
      </div>
    </>
  )
}
