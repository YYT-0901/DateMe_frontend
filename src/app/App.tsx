import { Bell, CalendarDays, Inbox, RefreshCw, Search, UsersRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Activity, BookingSummary, Proposal, Snapshot } from '../api/types'
import { Avatar, Brand, Button, DownloadAppLink, Field, Modal, Notice, Status } from '../components/ui'
import { Auth } from '../features/auth/Auth'
import { CalendarSprite } from '../features/assistant/CalendarSprite'
import { ActivityDetails, BookingDetails, ProposalDetails } from '../features/bookings/BookingDetails'
import {
  AvailabilityForm,
  DeleteActivityForm,
  EventForm,
  ProposalForm,
  VisibilityForm,
} from '../features/bookings/BookingForms'
import { Bookings, type BookingView } from '../features/bookings/Bookings'
import { Calendar } from '../features/calendar/Calendar'
import { Friends, InviteForm, type FriendsView } from '../features/friends/Friends'
import { Notifications } from '../features/notifications/Notifications'
import { Settings, type SettingsTab } from '../features/settings/Settings'
import {
  friendsOf,
  isFriend,
  isParticipant,
  nameOf,
  otherPerson,
  pendingCount,
  pendingInviteCount,
} from '../lib/snapshot'
import { rangeLabel, weekFor, zonedParts } from '../lib/time'
import { useWorkspace } from './useWorkspace'

const navigation = [
  { id: 'calendar', label: '日程', icon: CalendarDays },
  { id: 'bookings', label: '预约', icon: Inbox },
  { id: 'friends', label: '好友', icon: UsersRound },
  { id: 'messages', label: '消息', icon: Bell },
] as const
type Route = (typeof navigation)[number]['id'] | 'settings'
const defaultSettingsTab: SettingsTab = 'account'
type Overlay =
  | { type: 'search' | 'availability' | 'invite' }
  | { type: 'activity' | 'edit-activity' | 'delete-activity'; id: string; calendar: string }
  | { type: 'booking' | 'proposal'; id: string }
  | { type: 'event'; kind: 'activity' | 'booking'; owner?: string; day?: string; time?: string }
  | { type: 'visibility'; id: string; calendar?: string; booking?: string }
  | { type: 'new-proposal'; booking: string; kind: 'change' | 'cancel' }

const currentRoute = (): Route =>
  location.hash === '#settings' || (!location.hash && location.pathname === '/settings')
    ? 'settings'
    : (navigation.find((item) => `#${item.id}` === location.hash)?.id ?? 'calendar')

const routeHref = (route: Route) => `/#${route}`

function SearchDialog({
  state,
  zone,
  onClose,
  onPerson,
  onBooking,
}: {
  state: Snapshot
  zone: string
  onClose: () => void
  onPerson: (id: string) => void
  onBooking: (booking: BookingSummary) => void
}) {
  const [query, setQuery] = useState('')
  const term = query.trim().toLocaleLowerCase()
  const matches = (input: string) => input.toLocaleLowerCase().includes(term)
  const friends = friendsOf(state).filter((person) => matches(person.name))
  const bookings = state.bookings.filter(
    (booking) =>
      isParticipant(state, booking) &&
      (matches(booking.title) || matches(nameOf(state, otherPerson(state, booking)))),
  )
  return (
    <Modal title="搜索" description="查找你的好友和参与的预约。" onClose={onClose}>
      <Field label="搜索内容">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="好友昵称或预约名称"
        />
      </Field>
      <h3>好友</h3>
      {friends.map((person) => (
        <button className="search-result" key={person.id} onClick={() => onPerson(person.id)}>
          <Avatar name={person.name} />
          {person.name}
        </button>
      ))}
      {!friends.length && <p className="muted">没有匹配的好友。</p>}
      <h3>预约</h3>
      {bookings.map((booking) => (
        <button className="search-result" key={booking.id} onClick={() => onBooking(booking)}>
          <strong>{booking.title}</strong>
          <small>{rangeLabel(booking, zone, true)}</small>
          <Status status={booking.status} />
        </button>
      ))}
      {!bookings.length && <p className="muted">没有匹配的预约。</p>}
    </Modal>
  )
}

function SignedIn({ workspace, state }: { workspace: ReturnType<typeof useWorkspace>; state: Snapshot }) {
  const [route, setRoute] = useState(currentRoute)
  const [targetId, setTarget] = useState(state.viewer)
  const [bookingView, setBookingView] = useState<BookingView>('inbox')
  const [friendView, setFriendView] = useState<FriendsView>('friends')
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(defaultSettingsTab)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const main = useRef<HTMLElement>(null)
  const poll = useRef(workspace.poll)
  const {
    action,
    now,
    reading,
    refresh,
    working,
    clear,
    setToast,
    loadBooking,
    loadBookings,
    loadCalendar,
    loadFriends,
    loadNotifications,
    loadSettings,
    setActive,
  } = workspace
  const me = state.people.find((person) => person.id === state.viewer)
  const zone = state.timezone
  const target = isFriend(state, targetId) ? targetId : state.viewer
  const navBadges: Partial<Record<Route, { count: number; description: string }>> = {
    bookings: { count: pendingCount(state), description: '待处理' },
    friends: { count: pendingInviteCount(state), description: '待处理邀请' },
    messages: { count: state.counts.unreadMessages, description: '未读' },
  }
  const dismiss = () => setOverlay(null)

  useEffect(() => {
    function update() {
      const next = currentRoute()
      if (next === 'settings') setSettingsTab(defaultSettingsTab)
      setRoute(next)
      setOverlay(null)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    poll.current = workspace.poll
  }, [workspace.poll])
  useEffect(() => {
    switch (route) {
      case 'calendar':
        setActive({ route, owner: target, week: state.week })
        void loadCalendar(target, state.week)
        break
      case 'bookings':
        setActive({ route })
        void loadBookings()
        break
      case 'friends':
        setActive({ route })
        void loadFriends()
        break
      case 'messages':
        setActive({ route })
        void loadNotifications()
        break
      case 'settings':
        setActive({ route })
        void loadSettings()
        break
    }
  }, [loadBookings, loadCalendar, loadFriends, loadNotifications, loadSettings, route, setActive, target])
  useEffect(() => {
    if (route === 'settings' || overlay || working || reading) return
    const timer = window.setInterval(() => poll.current(), 30_000)
    return () => window.clearInterval(timer)
  }, [route, overlay, working, reading])

  function navigate(next: Route) {
    if (next === 'settings') setSettingsTab(defaultSettingsTab)
    if (next === route) return
    history.pushState(null, '', routeHref(next))
    setRoute(next)
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  function viewCalendar(id: string) {
    setTarget(id)
    dismiss()
    navigate('calendar')
  }
  async function openBooking(id: string) {
    const booking = await loadBooking(id)
    if (booking) setOverlay({ type: 'booking', id })
    else setToast('无法加载这条预约详情。')
  }
  function openActivity(activity: Activity) {
    if (
      activity.readable &&
      activity.bookingId &&
      (activity.owner === state.viewer || activity.requester === state.viewer)
    )
      void openBooking(activity.bookingId)
    else setOverlay({ type: 'activity', id: activity.id, calendar: target })
  }
  async function openProposal(proposal: Proposal) {
    if (await loadBooking(proposal.booking)) setOverlay({ type: 'proposal', id: proposal.id })
  }
  function openEvent(kind: 'activity' | 'booking', owner?: string, day?: string, time?: string) {
    if (kind === 'booking' && !friendsOf(state).length) {
      setToast('先邀请一位朋友，双方确认后就可以预约。')
      dismiss()
      navigate('friends')
      return
    }
    setOverlay({ type: 'event', kind, owner, day, time })
  }

  function renderOverlay() {
    if (!overlay) return null
    const common = { state, zone, now, action, onClose: dismiss }
    const findBooking = (id: string) => state.bookingDetails[id]
    const findActivity = (calendar: string, id: string) =>
      state.calendars[calendar]?.find((item) => item.id === id)
    switch (overlay.type) {
      case 'search':
        return (
          <SearchDialog
            {...common}
            onPerson={viewCalendar}
            onBooking={(booking) => void openBooking(booking.id)}
          />
        )
      case 'availability':
        return <AvailabilityForm {...common} />
      case 'invite':
        return (
          <InviteForm
            {...common}
            onSent={() => {
              setFriendView('invites')
              navigate('friends')
            }}
          />
        )
      case 'event':
        return (
          <EventForm
            key={overlay.kind}
            {...common}
            type={overlay.kind}
            owner={overlay.owner}
            day={overlay.day}
            time={overlay.time}
            onSaved={() => {
              if (overlay.kind === 'booking') {
                setBookingView('sent')
                navigate('bookings')
                dismiss()
              } else viewCalendar(state.viewer)
            }}
          />
        )
      case 'activity': {
        const { calendar, id } = overlay
        const activity = findActivity(calendar, id)
        if (activity)
          return (
            <ActivityDetails
              {...common}
              activity={activity}
              onVisibility={() => setOverlay({ type: 'visibility', id, calendar })}
              onChooseTime={() => openEvent('booking', calendar)}
              onEdit={() => setOverlay({ type: 'edit-activity', id, calendar })}
              onDelete={() => setOverlay({ type: 'delete-activity', id, calendar })}
            />
          )
        break
      }
      case 'edit-activity':
      case 'delete-activity': {
        const { id, calendar } = overlay
        const activity = findActivity(calendar, id)
        if (!activity?.readable || activity.owner !== state.viewer || activity.bookingId) break
        const onClose = () => setOverlay({ type: 'activity', id, calendar })
        if (overlay.type === 'edit-activity') {
          return (
            <EventForm {...common} type="activity" activity={activity} onClose={onClose} onSaved={dismiss} />
          )
        }
        return <DeleteActivityForm {...common} activity={activity} onClose={onClose} onDeleted={dismiss} />
      }
      case 'booking': {
        const booking = findBooking(overlay.id)
        if (booking)
          return (
            <BookingDetails
              {...common}
              booking={booking}
              onVisibility={() =>
                setOverlay({ type: 'visibility', id: `activity-${booking.id}`, booking: booking.id })
              }
              onProposal={openProposal}
              onNewProposal={(kind) => setOverlay({ type: 'new-proposal', booking: booking.id, kind })}
            />
          )
        break
      }
      case 'proposal': {
        const proposal = state.proposals.find(
          (item) => item.id === overlay.id && (item.from === state.viewer || item.to === state.viewer),
        )
        const booking = proposal && findBooking(proposal.booking)
        if (proposal && booking)
          return (
            <ProposalDetails
              {...common}
              proposal={proposal}
              booking={booking}
              onBack={() => void openBooking(booking.id)}
            />
          )
        break
      }
      case 'visibility': {
        const item = overlay.calendar
          ? findActivity(overlay.calendar, overlay.id)
          : overlay.booking
            ? findBooking(overlay.booking)
            : undefined
        if (item?.owner === state.viewer && (!('readable' in item) || item.readable))
          return <VisibilityForm {...common} item={item} id={overlay.id} />
        break
      }
      case 'new-proposal': {
        const booking = findBooking(overlay.booking)
        if (booking?.status === 'confirmed')
          return <ProposalForm {...common} booking={booking} kind={overlay.kind} />
        break
      }
    }
    return (
      <Modal title="记录已更新" description="此记录已变化或不再可查看。" onClose={dismiss}>
        <div className="dialog-actions">
          <Button onClick={dismiss}>关闭</Button>
        </div>
      </Modal>
    )
  }

  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault()
          main.current?.focus()
        }}
      >
        跳到主要内容
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <a
            className="brand-link"
            href={routeHref('calendar')}
            onClick={(event) => {
              event.preventDefault()
              viewCalendar(state.viewer)
            }}
          >
            <Brand />
          </a>
          <nav className="main-nav" aria-label="主导航">
            {navigation.map(({ id, label, icon: Icon }) => {
              const badge = navBadges[id]
              return (
                <a
                  key={id}
                  href={routeHref(id)}
                  aria-current={route === id ? 'page' : undefined}
                  aria-label={
                    badge && badge.count > 0 ? `${label}，${badge.count} 条${badge.description}` : undefined
                  }
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                    event.preventDefault()
                    dismiss()
                    if (id === 'calendar') setTarget(state.viewer)
                    navigate(id)
                  }}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{label}</span>
                  {badge && badge.count > 0 && (
                    <span className="nav-count" aria-hidden="true">
                      {badge.count}
                    </span>
                  )}
                </a>
              )
            })}
          </nav>
          <div className="topbar-tools">
            <DownloadAppLink />
            <Button
              className="icon-button"
              variant="quiet"
              aria-label="搜索"
              onClick={() =>
                void loadBookings().then((result) => {
                  if (result) setOverlay({ type: 'search' })
                })
              }
            >
              <Search size={20} />
            </Button>
            <Button
              className="icon-button"
              variant="quiet"
              aria-label="刷新"
              disabled={reading || working}
              onClick={() => void refresh()}
            >
              <RefreshCw size={18} />
            </Button>
            <Button
              className="profile-button"
              variant="quiet"
              onClick={() => navigate('settings')}
              aria-label="打开偏好设置"
            >
              <Avatar name={me?.name || ''} />
              <span>{me?.name}</span>
            </Button>
          </div>
        </div>
      </header>
      <main className="workspace" id="main-content" tabIndex={-1} ref={main} aria-busy={reading || working}>
        {workspace.error && (
          <Notice error>
            {workspace.error} <Button onClick={() => void refresh()}>重试</Button>
          </Notice>
        )}
        {route === 'calendar' && state.calendarOwner === target && (
          <Calendar
            {...{ state, zone, now, target }}
            busy={reading || working}
            onWeek={(week) => {
              if (week !== state.week) {
                setActive({ route: 'calendar', owner: target, week })
                void loadCalendar(target, week)
              }
            }}
            onTarget={setTarget}
            onActivity={openActivity}
            onSlot={(day, time) =>
              openEvent(target === state.viewer ? 'activity' : 'booking', target, day, time)
            }
            onAvailability={() => setOverlay({ type: 'availability' })}
            onBooking={(booking) => void openBooking(booking.id)}
          />
        )}
        {route === 'bookings' && workspace.loaded.bookings && (
          <Bookings
            {...{ state, zone, action }}
            view={bookingView}
            setView={setBookingView}
            onCreate={() => openEvent('booking', target)}
            onOpen={(booking) => void openBooking(booking.id)}
            onProposal={(proposal) => void openProposal(proposal)}
          />
        )}
        {route === 'friends' && workspace.loaded.friends && (
          <Friends
            {...{ state, action }}
            view={friendView}
            setView={setFriendView}
            onInvite={() => setOverlay({ type: 'invite' })}
            onCalendar={viewCalendar}
          />
        )}
        {route === 'messages' && workspace.loaded.messages && (
          <Notifications {...{ state, zone, action }} onBooking={(id) => void openBooking(id)} />
        )}
        {route === 'settings' && workspace.loaded.settings && (
          <Settings
            {...{ state, zone, action }}
            tab={settingsTab}
            onTabChange={setSettingsTab}
            onSessionExpired={clear}
          />
        )}
        {((route === 'calendar' && state.calendarOwner !== target) ||
          (route !== 'calendar' && !workspace.loaded[route])) && (
          <div className="panel loading" role="status">正在加载当前页面…</div>
        )}
      </main>
      {renderOverlay()}
      <CalendarSprite
        csrf={state.csrf}
        visible={!overlay}
        onSessionExpired={clear}
        onSaved={() => refresh(state.week)}
        onCalendar={(start) => {
          setTarget(state.viewer)
          navigate('calendar')
          if (start) void refresh(weekFor(zonedParts(start, zone).day))
        }}
      />
      <div className="toast-area" role="status" aria-live="polite" aria-atomic="true">
        {workspace.toast && (
          <div className="panel toast">
            {workspace.toast}
            <Button variant="quiet" aria-label="关闭提示" onClick={() => setToast('')}>
              ×
            </Button>
          </div>
        )}
      </div>
    </>
  )
}

export function App() {
  const workspace = useWorkspace()
  if (workspace.state)
    return <SignedIn key={workspace.state.viewer} state={workspace.state} workspace={workspace} />
  if (workspace.state === undefined && !workspace.error)
    return (
      <main className="loading" role="status">
        <Brand />
        正在打开日程…
      </main>
    )
  return (
    <Auth
      authenticate={workspace.authenticate}
      connectionError={workspace.error}
      retry={() => void workspace.refresh()}
    />
  )
}
