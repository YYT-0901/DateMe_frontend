import type { Booking, Snapshot } from '../api/types'

export const person = (state: Snapshot, id: string | undefined) => state.people.find((item) => item.id === id)
export const nameOf = (state: Snapshot, id: string | undefined) => person(state, id)?.name || '未知用户'
export const isFriend = (state: Snapshot, id: string) =>
  id !== state.viewer && state.friendships.some((pair) => pair.includes(state.viewer) && pair.includes(id))
export const friendsOf = (state: Snapshot) => state.people.filter((item) => isFriend(state, item.id))
export const isParticipant = (state: Snapshot, booking: Booking) =>
  booking.owner === state.viewer || booking.requester === state.viewer
export const otherPerson = (state: Snapshot, booking: Booking) =>
  booking.owner === state.viewer ? booking.requester : booking.owner
export const pendingProposal = (state: Snapshot, booking: string) =>
  state.proposals.find((item) => item.booking === booking && item.status === 'pending')
export const pendingCount = (state: Snapshot) =>
  state.bookings.filter((item) => item.owner === state.viewer && item.status === 'pending').length +
  state.proposals.filter((item) => item.to === state.viewer && item.status === 'pending').length
export const pendingInviteCount = (state: Snapshot) =>
  state.invites.filter((item) => item.to === state.viewer && item.status === 'pending').length

export function availableFor(state: Snapshot, owner: string, start: number, end: number) {
  let cursor = start
  const windows = state.availability
    .filter((item) => item.owner === owner)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  for (const window of windows) {
    if (Date.parse(window.start) > cursor) break
    cursor = Math.max(cursor, Date.parse(window.end))
    if (cursor >= end) return true
  }
  return false
}
