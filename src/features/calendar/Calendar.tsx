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
import type { Activity, BookingSummary, Snapshot } from '../../api/types'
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
import { useI18n } from '../../lib/i18n'
import { availableFor, friendsOf, nameOf } from '../../lib/snapshot'
import {
  addDays,
  dayLabel,
  localInstant,
  miniWeekdaysFor,
  monthYearLabel,
  pad,
  rangeLabel,
  weekdaysFor,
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
  onBooking: (booking: BookingSummary) => void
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
  const { t } = useI18n()
  return activity.readable ? (
    <Badge tone={activity.bookingId ? 'blue' : 'green'}>
      {activity.bookingId ? t.calendar.statusConfirmed : t.calendar.statusPersonal}
    </Badge>
  ) : (
    <Badge>
      <LockKeyhole size={12} aria-hidden="true" />
      {t.calendar.statusBusy}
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
  const { locale, t } = useI18n()
  const weekdays = weekdaysFor(locale)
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
    <div className="week-scroll" ref={pane} tabIndex={0} role="region" aria-label={t.calendar.weekRegionAria}>
      <div className="week-grid">
        <div className="week-heading week-offset">{offset}</div>
        {days.map((day, index) => (
          <div className={`week-heading${day === local.day ? ' is-today' : ''}`} key={day}>
            <span>{t.calendar.weekdayHeader(weekdays[index])}</span>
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
                const start = localInstant(day, time, zone, locale)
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
                  aria-label={t.calendar.slotAria(day, time, self)}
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
                  aria-label={`${activity.title} ${rangeLabel(activity, zone, false, locale)}`}
                >
                  <strong>
                    {!activity.readable && <LockKeyhole size={12} aria-hidden="true" />}
                    {activity.title}
                  </strong>
                  <span>{rangeLabel(activity, zone, false, locale)}</span>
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
  const { locale, t } = useI18n()
  const weekdays = weekdaysFor(locale)
  const [showPast, setShowPast] = useState(false)
  const hidePast = days.includes(today) && days.some((day) => day < today)
  const visible = hidePast && !showPast ? days.filter((day) => day >= today) : days
  return (
    <div className="agenda">
      {hidePast && (
        <div className="agenda-toolbar">
          <Button variant="quiet" onClick={() => setShowPast(!showPast)}>
            {showPast ? t.calendar.hidePast : t.calendar.showPast}
          </Button>
        </div>
      )}
      {visible.map((day) => {
        const events = eventsFor(activities, day, zone)
        return (
          <section className="agenda-day" key={day}>
            <h3>
              {t.calendar.weekdayHeader(weekdays[days.indexOf(day)])} · {dayLabel(day, locale)}{' '}
              {day === today && <Badge tone="amber">{t.calendar.todayBadge}</Badge>}
            </h3>
            {events.map(({ activity }) => (
              <button key={activity.id} className="agenda-event" onClick={() => onActivity(activity)}>
                <span className="mono">{rangeLabel(activity, zone, false, locale)}</span>
                <strong>{activity.title}</strong>
                <EventStatus activity={activity} />
              </button>
            ))}
            {!events.length && <p className="muted">{t.calendar.noActivities}</p>}
            {day >= today && (
              <Button
                className="agenda-add"
                variant="quiet"
                onClick={() => onSlot(day)}
                aria-label={t.calendar.chooseTimeAria(day)}
              >
                <Plus size={14} aria-hidden="true" />
                {t.calendar.chooseTime}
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
  const { locale, t } = useI18n()
  const miniWeekdays = miniWeekdaysFor(locale)
  const [year, month] = week.split('-').map(Number)
  const offset = (new Date(`${week.slice(0, 7)}-01T12:00:00Z`).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return (
    <Panel className="rail-panel">
      <PanelBar aside={<CalendarDays size={16} aria-hidden="true" />}>
        {monthYearLabel(year, month, locale)}
      </PanelBar>
      <div className="mini-grid">
        {miniWeekdays.map((day, index) => (
          <span key={index}>{day}</span>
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
              aria-label={t.calendar.miniWeekAria(day)}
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
  const { locale, t } = useI18n()
  const [mode, setMode] = useState<'week' | 'agenda'>(() =>
    matchMedia('(max-width: 700px)').matches ? 'agenda' : 'week',
  )
  const self = target === state.viewer
  const today = zonedParts(now, zone).day
  const week = state.week
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index))
  const heading = self ? t.calendar.mySchedule : t.calendar.friendCalendar(nameOf(state, target, locale))
  const activities = state.calendars[target] ?? []
  const friends = friendsOf(state)
  const upcoming = state.nextBooking
  return (
    <>
      <PageHeading title={heading} description={self ? t.calendar.myDesc : t.calendar.friendDesc}>
        {self ? (
          <Button onClick={onAvailability}>
            <Clock3 size={17} aria-hidden="true" />
            {t.calendar.availabilityBtn}
          </Button>
        ) : (
          <Button onClick={() => onTarget(state.viewer)}>{t.calendar.backToMySchedule}</Button>
        )}
        <Button variant="primary" onClick={() => onSlot()}>
          <Plus size={18} aria-hidden="true" />
          {self ? t.calendar.newActivity : t.calendar.bookFriend}
        </Button>
      </PageHeading>
      <div className="calendar-layout">
        <Panel className="calendar-panel">
          <PanelBar
            aside={
              <span className="with-icon">
                <Globe2 size={15} aria-hidden="true" />
                {zoneLabel(zone, locale)}
              </span>
            }
          >
            {t.calendar.panelTitle}
          </PanelBar>
          <div className="calendar-controls">
            <div className="week-controls">
              <Button
                className="icon-button"
                aria-label={t.calendar.prevWeek}
                onClick={() => onWeek(addDays(week, -7))}
                disabled={busy}
              >
                <ChevronLeft size={20} />
              </Button>
              <Button
                className="icon-button"
                aria-label={t.calendar.nextWeek}
                onClick={() => onWeek(addDays(week, 7))}
                disabled={busy}
              >
                <ChevronRight size={20} />
              </Button>
              <Button onClick={() => onWeek(weekFor(today))} disabled={busy}>
                {t.calendar.today}
              </Button>
              <strong>
                {dayLabel(week, locale)} – {dayLabel(days[6], locale)}
              </strong>
            </div>
            <Choices
              label={t.calendar.viewGroupLabel}
              value={mode}
              onChange={setMode}
              options={[
                [
                  'week',
                  <>
                    <CalendarDays size={15} aria-hidden="true" />
                    {t.calendar.weekView}
                  </>,
                ],
                [
                  'agenda',
                  <>
                    <List size={15} aria-hidden="true" />
                    {t.calendar.agendaView}
                  </>,
                ],
              ]}
            />
          </div>
          {!self && (
            <Notice>
              <LockKeyhole size={15} aria-hidden="true" />
              {t.calendar.friendNotice}
            </Notice>
          )}
          {mode === 'week' ? (
            <WeekGrid {...{ days, activities, zone, now, state, target, onActivity, onSlot }} />
          ) : (
            <Agenda {...{ days, activities, zone, today, onActivity, onSlot }} />
          )}
          <div className="calendar-legend">
            <Badge tone="green">{t.calendar.legendPersonal}</Badge>
            <Badge tone="blue">{t.calendar.legendConfirmed}</Badge>
            <Badge>
              <LockKeyhole size={12} aria-hidden="true" />
              {t.calendar.legendBusy}
            </Badge>
          </div>
        </Panel>
        <aside className="calendar-rail" aria-label={t.calendar.railAria}>
          <MiniCalendar {...{ week, today, busy, onWeek }} />
          <Panel className="rail-panel">
            <PanelBar aside={<UsersRound size={17} aria-hidden="true" />}>{t.calendar.membersTitle}</PanelBar>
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
                      <span>{person.id === state.viewer ? t.calendar.mySchedule : person.name}</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  ),
              )}
            </div>
          </Panel>
          {self && (
            <Panel className="rail-panel">
              <PanelBar aside={<Clock3 size={16} aria-hidden="true" />}>{t.calendar.nextMeetupTitle}</PanelBar>
              {upcoming ? (
                <button className="rail-row rail-booking" onClick={() => onBooking(upcoming)}>
                  <span>
                    <strong>{upcoming.title}</strong>
                    <small>{rangeLabel(upcoming, zone, true, locale)}</small>
                  </span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <Empty title={t.calendar.noConfirmedBookings} />
              )}
            </Panel>
          )}
        </aside>
      </div>
    </>
  )
}
