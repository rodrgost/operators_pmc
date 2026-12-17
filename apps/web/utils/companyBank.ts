import {campaignTimeAt} from '../../../packages/rules/campaign-time.ts'

export interface BankLedgerEntry {
  turn: number
  sourceId: string
  entryType: string
  amountCents: number
  date: string
  description?: string
  detail?: string
}

export interface BankForecast {
  turns: number
  throughTurn: number
  salaryCents: number
  headquartersCents: number
  debtCents: number
  refundCents: number
  obligationsCents: number
  cashAfterObligationsCents: number
}

const categories = [
  { id: 'salary', title: 'Pessoal', color: '#7453ad', types: ['salary_payment', 'signing_bonus'] },
  { id: 'equipment', title: 'Equipamentos', color: '#298175', types: ['equipment_purchase', 'equipment_sale', 'equipment_maintenance', 'equipment_resupply', 'equipment_refurbish'] },
  { id: 'vehicles', title: 'Veículos', color: '#4b86a7', types: ['vehicle_purchase', 'vehicle_sale', 'vehicle_maintenance'] },
  { id: 'headquarters', title: 'Sede', color: '#b97f32', types: ['headquarters_upgrade', 'headquarters_maintenance'] },
  { id: 'operations', title: 'Operações e inteligência', color: '#456ec2', types: ['mission_mobilization', 'intelligence_analysis', 'advance_refund'] },
  { id: 'activities', title: 'Tratamentos e treinos anteriores', color: '#a35377', types: ['operator_training', 'operator_treatment', 'training_removal_refund'] },
  { id: 'debt', title: 'Dívidas em atraso', color: '#a35377', types: [] },
  { id: 'orders', title: 'Ordens pendentes (líquido)', color: '#60708b', types: [] },
  { id: 'other', title: 'Outras despesas', color: '#60708b', types: [] },
]

export function bankLedgerNewest<T extends { turn: number }>(ledger: T[]) {
  return [...ledger].sort((a, b) => b.turn - a.turn)
}

export function bankHistory(ledger: BankLedgerEntry[], currentTurn: number, cashCents: number, startTurn: number) {
  const movements = new Map<number, number>()
  for (const entry of ledger) {
    if (entry.turn <= startTurn || entry.turn > currentTurn) continue
    movements.set(entry.turn, (movements.get(entry.turn) ?? 0) + entry.amountCents)
  }
  let balance = cashCents - [...movements.values()].reduce((sum, amount) => sum + amount, 0)
  return Array.from({ length: currentTurn - startTurn + 1 }, (_, index) => {
    const turn = startTurn + index
    balance += movements.get(turn) ?? 0
    return { turn, balance }
  })
}

function breakdown(amounts: Map<string, number>) {
  const total = [...amounts.values()].reduce((sum, amount) => sum + amount, 0)
  return categories.flatMap(({ id, title, color }) => {
    const amount = amounts.get(id) ?? 0
    return amount > 0 ? [{ id, title, color, amount, share: 100 * amount / total }] : []
  })
}

export function bankSpending(ledger: BankLedgerEntry[]) {
  const amounts = new Map<string, number>()
  for (const entry of ledger) {
    if (entry.amountCents >= 0) continue
    const id = categories.find(category => category.types.includes(entry.entryType))?.id ?? 'other'
    amounts.set(id, (amounts.get(id) ?? 0) - entry.amountCents)
  }
  return breakdown(amounts)
}

export function bankSchedule(forecasts: BankForecast[], cashCents: number) {
  const last = forecasts.at(-1)
  if (!last) return { spending: [], entries: [] }
  const orderMovement = last.cashAfterObligationsCents + last.obligationsCents - cashCents
  const amounts = new Map([
    ['salary', last.salaryCents], ['headquarters', last.headquartersCents],
    ['operations', last.refundCents], ['debt', last.debtCents], ['orders', Math.max(0, -orderMovement)],
  ])
  const entries: { turn: number; title: string; amount: number }[] = []
  let previous: BankForecast | undefined
  for (const point of forecasts) {
    const movements = [
      { title: 'Salários', amount: -(point.salaryCents - (previous?.salaryCents ?? 0)) },
      { title: 'Manutenção da sede', amount: -(point.headquartersCents - (previous?.headquartersCents ?? 0)) },
      { title: 'Devolução de adiantamento', amount: -(point.refundCents - (previous?.refundCents ?? 0)) },
      { title: 'Dívidas em atraso', amount: -(point.debtCents - (previous?.debtCents ?? 0)) },
    ]
    if (!previous) movements.unshift({ title: 'Efeito líquido das ordens pendentes', amount: orderMovement })
    entries.push(...movements.filter(entry => entry.amount !== 0).map(entry => ({ ...entry, turn: point.throughTurn })))
    previous = point
  }
  return { spending: breakdown(amounts), entries }
}


export function bankMonthStart(date:string,currentTurn:number,dailyFromTurn=0) {
  const current=campaignTimeAt(date,currentTurn,currentTurn,dailyFromTurn)
  let turn=currentTurn
  while(turn>0) {
    const previous=campaignTimeAt(date,currentTurn,turn-1,dailyFromTurn)
    if(previous.getUTCFullYear()!==current.getUTCFullYear()||previous.getUTCMonth()!==current.getUTCMonth())break
    turn--
  }
  return turn
}

export function bankMonthlyTotals(ledger:BankLedgerEntry[],date:string) {
  const current=new Date(date)
  return ledger.reduce((totals,entry)=>{
    const day=new Date(entry.date)
    if(day.getUTCFullYear()!==current.getUTCFullYear()||day.getUTCMonth()!==current.getUTCMonth()||day>current)return totals
    if(entry.amountCents>0)totals.income+=entry.amountCents
    else totals.expenses-=entry.amountCents
    return totals
  },{income:0,expenses:0})
}
