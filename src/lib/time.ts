import type { Range } from '../api/types'
import { InputError, zones } from './copy'

const hourMs = 3_600_000
const formatters = new Map<string, Intl.DateTimeFormat>()
export const weekdays = ['一', '二', '三', '四', '五', '六', '日']
export const pad = (value: number) => String(value).padStart(2, '0')
export const zoneLabel = (zone: string) => zones.find(([id]) => id === zone)?.[1] ?? zone

export function addDays(day: string, count: number) {
  const value = new Date(`${day}T12:00:00Z`)
  value.setUTCDate(value.getUTCDate() + count)
  return value.toISOString().slice(0, 10)
}

export function weekFor(day: string) {
  const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7
  return addDays(day, -weekday)
}

export function zonedParts(value: string | number, zone: string) {
  let formatter = formatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    formatters.set(zone, formatter)
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(value)).map((part) => [part.type, part.value]),
  )
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    hour: Number(parts.hour) + Number(parts.minute) / 60,
  }
}

export function localInstant(day: string, time: string, zone: string) {
  const target = Date.parse(`${day}T${time}:00Z`)
  if (!Number.isFinite(target)) throw new InputError('请选择有效的日期和开始时间。')
  let value = target
  for (let attempt = 0; attempt < 3; attempt++) {
    const part = zonedParts(value, zone)
    value += target - Date.parse(`${part.day}T${part.time}:00Z`)
  }
  const matching = (instant: number) => {
    const part = zonedParts(instant, zone)
    return part.day === day && part.time === time
  }
  if (!matching(value)) throw new InputError('该地区不存在这个当地时间，请换一个时间。')
  if ([value - hourMs, value + hourMs].some(matching))
    throw new InputError('该当地时间存在夏令时歧义，请换一个时间。')
  return value
}

export function rangeFromLocal(day: string, time: string, hours: number, zone: string): Range {
  if (!Number.isSafeInteger(hours) || hours < 1) throw new InputError('请输入有效的正整数小时。')
  const start = localInstant(day, time, zone)
  const end = new Date(start + hours * hourMs)
  if (!Number.isFinite(end.getTime())) throw new InputError('结束时间超出了可表示的日期范围。')
  return { start: new Date(start).toISOString(), end: end.toISOString() }
}

export const duration = (range: Range) => (Date.parse(range.end) - Date.parse(range.start)) / hourMs
export const nextSlot = (now: number, zone: string) =>
  zonedParts(Math.ceil((now + 60_000) / (hourMs / 2)) * (hourMs / 2), zone)
export const dayLabel = (day: string) => `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`

export function rangeLabel(range: Range, zone: string, full = false) {
  const start = zonedParts(range.start, zone)
  const end = zonedParts(range.end, zone)
  return `${full ? `${dayLabel(start.day)} · ` : ''}${start.time}–${start.day === end.day ? '' : `${dayLabel(end.day)} `}${end.time}`
}

export const timestamp = (instant: string, zone: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(instant))
