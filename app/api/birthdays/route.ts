import { getMemberBirthdays } from '@/lib/data'
import { romeToday, secondsUntilRomeMidnight, upcomingBirthdays } from '@/lib/birthdays'

// Dynamic (the default for GET handlers), cached by the CDN until midnight in Rome. Not ISR: a
// time-based revalidate serves the stale copy to the first request after it expires, so the first
// visitors of the morning got yesterday's birthdays. Each CDN miss reads only the members with a
// birthday in the next days (index member_birthday_md_idx).

const DAYS = 7

export async function GET() {
  const now = new Date()
  const today = romeToday(now)
  const members = await getMemberBirthdays(today, DAYS)
  return Response.json(upcomingBirthdays(members, today, DAYS), {
    headers: { 'Cache-Control': `public, max-age=0, s-maxage=${secondsUntilRomeMidnight(now)}` },
  })
}
