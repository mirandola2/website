// Upcoming birthdays, computed on the server. Kept free of server-only imports so the day math
// can be unit-tested (lib/birthdays.test.ts).

import { firstName } from './format'

export interface UpcomingBirthday {
  name: string
  last_initial: string
  // Days until the birthday: 0 = today
  t_minus: number
}

const DAY_MS = 24 * 60 * 60 * 1000

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

// Today's date (YYYY-MM-DD) in Italy, whatever the server's timezone
export function romeToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

// Rome's UTC offset in ms at `instant` (+1h in winter, +2h in summer)
function romeOffsetMs(instant: number) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', timeZoneName: 'longOffset' })
    .formatToParts(instant)
    .find(p => p.type === 'timeZoneName')!.value // 'GMT+01:00'
  const [, sign, h, m] = /GMT([+-])(\d{2}):(\d{2})/.exec(name) ?? ['', '+', '0', '0']
  return (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m)) * 60 * 1000
}

// Seconds from `now` to the next midnight in Rome: how long the birthdays of today stay right.
// Exact on DST days too (the clocks change at 2-3 AM, so the offset at midnight is the one an
// hour before it).
export function secondsUntilRomeMidnight(now = new Date()) {
  const [year, month, day] = romeToday(now).split('-').map(Number)
  const midnightUtc = Date.UTC(year, month - 1, day + 1)
  const midnight = midnightUtc - romeOffsetMs(midnightUtc - 60 * 60 * 1000)
  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000))
}

// Feb 29 birthdays are celebrated on Feb 28 in non-leap years
function birthdayInYear(year: number, month: number, day: number) {
  if (month === 2 && day === 29 && !isLeapYear(year)) day = 28
  return Date.UTC(year, month - 1, day)
}

// Days from `today` to the next occurrence of `birthday` (both YYYY-MM-DD)
export function daysUntilBirthday(birthday: string, today: string) {
  const [, month, day] = birthday.split('-').map(Number)
  const [year, todayMonth, todayDay] = today.split('-').map(Number)
  const start = Date.UTC(year, todayMonth - 1, todayDay)
  let next = birthdayInYear(year, month, day)
  if (next < start) next = birthdayInYear(year + 1, month, day)
  return Math.round((next - start) / DAY_MS)
}

// The 'MM-DD' range (as in member.birthday) that holds every birthday of the next `days` days from
// `today`, for the database query: one day more than needed, so that Feb 29 birthdays (celebrated
// on Feb 28 in non-leap years) are always in. `from` > `to` when it spans New Year.
export function birthdayWindow(today: string, days: number) {
  const [year, month, day] = today.split('-').map(Number)
  const end = new Date(Date.UTC(year, month - 1, day) + (days + 1) * DAY_MS)
  return { from: today.slice(5), to: end.toISOString().slice(5, 10) }
}

// Only the first name and the initial of the next word leave the server, as with the old Worker
export function upcomingBirthdays(
  members: { fullName: string; birthday: string }[],
  today: string,
  days = 7,
): UpcomingBirthday[] {
  return members
    .map(m => ({ fullName: m.fullName.trim(), t_minus: daysUntilBirthday(m.birthday, today) }))
    .filter(m => m.t_minus <= days)
    .sort((a, b) => a.t_minus - b.t_minus || a.fullName.localeCompare(b.fullName))
    .map(({ fullName, t_minus }) => {
      const name = firstName(fullName)
      return { name, last_initial: fullName.slice(name.length).trim().charAt(0), t_minus }
    })
}
