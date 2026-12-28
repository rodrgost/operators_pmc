import { rules } from './index.ts'

const weekday = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'short' })
const month = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'short' })
const dayMs = 86_400_000

function elapsedHours(turn: number, dailyFromTurn: number) {
 const legacyTurns = Math.min(turn, dailyFromTurn)
 return legacyTurns * 6 + (turn - legacyTurns) * rules.hoursPerTurn
}

export function campaignTimeAt(date: string, currentTurn: number, targetTurn: number, dailyFromTurn = 0) {
 return new Date(Date.parse(date) + (elapsedHours(targetTurn, dailyFromTurn) - elapsedHours(currentTurn, dailyFromTurn)) * 3_600_000)
}

// Every monthly commitment falls on the first turn of a calendar month.
export type CampaignCalendar = { startDate: string; dailyFromTurn?: number }

function monthIndex(calendar: CampaignCalendar, turn: number) {
 const date = campaignTimeAt(calendar.startDate, 0, turn, calendar.dailyFromTurn)
 return date.getUTCFullYear() * 12 + date.getUTCMonth()
}

export function isMonthStart(calendar: CampaignCalendar, turn: number) {
 return turn > 0 && monthIndex(calendar, turn) !== monthIndex(calendar, turn - 1)
}

export function nextMonthTurn(calendar: CampaignCalendar, turn: number) {
 let next = turn + 1
 while (!isMonthStart(calendar, next)) next++
 return next
}

export function currentMonthTurn(calendar: CampaignCalendar, turn: number) {
 let first = turn
 while (first > 0 && !isMonthStart(calendar, first)) first--
 return first
}

// Same day next month, or its last day when that month is shorter.
export function daysToSameDayNextMonth(date: Date) {
 const year = date.getUTCFullYear(), month = date.getUTCMonth()
 const lastDay = new Date(Date.UTC(year, month + 2, 0)).getUTCDate()
 const target = Date.UTC(year, month + 1, Math.min(date.getUTCDate(), lastDay))
 return Math.round((target - Date.UTC(year, month, date.getUTCDate())) / dayMs)
}

export function campaignDay(date: Date) {
 return `${weekday.format(date).replace('.', '')}, ${date.getUTCDate()} ${month.format(date).replace('.', '')}`
}

export function campaignHour(date: Date) {
 return formatClock(date.getUTCHours(),date.getUTCMinutes())
}
function formatClock(hours:number|string,minutes:number|string) {
 return String(hours).padStart(2,'0')+':'+String(minutes).padStart(2,'0')
}

// Pending orders can carry a preview saved before the clock format changed.
export function normalizeSavedClock(text?:string) {
 return text?.replace(/(\b\d{1,2} [\p{L}]{3}(?: \d{4})? · )(\d{1,2})h(\d{2})?\b/gu,
  (_,date,hours,minutes)=>date+formatClock(hours,minutes??0))
}

export function campaignDateTime(date: Date, includeYear = false) {
 if (!Number.isFinite(date.getTime())) return 'Data indisponível'
 return campaignDay(date) + (includeYear ? ' ' + date.getUTCFullYear() : '')
}

export function campaignDayOffset(date: Date, today: Date) {
 return Math.floor(date.getTime() / dayMs) - Math.floor(today.getTime() / dayMs)
}

export function campaignDuration(turns: number) {
 if (turns === rules.turnsPerWeek) return '1 semana'
 return turns + (turns === 1 ? ' dia' : ' dias')
}
