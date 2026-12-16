import { expect, it } from 'vitest'
import { bankHistory, bankSchedule, bankSpending, bankMonthStart, bankMonthlyTotals, type BankLedgerEntry } from '../apps/web/utils/companyBank.ts'

const entry = (turn: number, entryType: string, amountCents: number): BankLedgerEntry =>
  ({ turn, entryType, amountCents, date: '', sourceId: turn + ':' + entryType })

it('reconstitui o saldo a partir do caixa atual e agrega movimentos no mesmo turno', () => {
  const ledger = [entry(32, 'salary_payment', -500), entry(32, 'mission_advance', 1_000), entry(29, 'equipment_purchase', -600)]
  const history = bankHistory(ledger, 32, 10_000, 4)
  expect(history[0]).toEqual({ turn: 4, balance: 10_100 })
  expect(history.at(-2)).toEqual({ turn: 31, balance: 9_500 })
  expect(history.at(-1)).toEqual({ turn: 32, balance: 10_000 })
})

it('agrupa apenas despesas e mantém tipos desconhecidos no extrato', () => {
  const spending = bankSpending([entry(1, 'salary_payment', -3_000), entry(2, 'future_type', -1_000), entry(2, 'mission_advance', 2_000)])
  expect(spending.map(({ id, share }) => [id, share])).toEqual([['salary',75],['other',25]])
})

it('separa compras e manutenção de equipamentos e veículos, inclusive no histórico', () => {
  const spending = bankSpending([
    entry(1, 'equipment_purchase', -600), entry(2, 'equipment_resupply', -100),
    entry(1, 'vehicle_purchase', -2_000), entry(3, 'vehicle_maintenance', -300),
    entry(4, 'vehicle_sale', 500),
  ])
  expect(spending.map(({ id, amount }) => [id, amount])).toEqual([['equipment', 700], ['vehicles', 2_300]])
  expect(spending.reduce((total, item) => total + item.share, 0)).toBeCloseTo(100)
})

it('decompõe a projeção acumulada sem duplicar dívidas e ordens pendentes', () => {
  const first = { turns: 1, throughTurn: 9, salaryCents: 0, headquartersCents: 0, debtCents: 200, refundCents: 0, obligationsCents: 200, cashAfterObligationsCents: 9_500 }
  const second = { ...first, turns: 2, throughTurn: 10, salaryCents: 800, obligationsCents: 1_000, cashAfterObligationsCents: 8_700 }
  const schedule = bankSchedule([first, second], 10_000)
  expect(schedule.entries.map(({ turn, amount }) => [turn, amount])).toEqual([[9,-300],[9,-200],[10,-800]])
  expect(schedule.spending.reduce((sum, category) => sum + category.amount, 0)).toBe(1_300)
  expect(bankSchedule([], 10_000)).toEqual({ spending: [], entries: [] })
})


it('usa o mês do calendário e soma receitas e despesas realizadas no período',()=>{
 const date='2030-03-13T00:00:00.000Z'
 expect(bankMonthStart(date,71)).toBe(59)
 const rows=[{...entry(58,'salary_payment',-300),date:'2030-02-28T00:00:00.000Z'}, {...entry(59,'mission',1000),date:'2030-03-01T00:00:00.000Z'}, {...entry(71,'equipment_purchase',-250),date}]
 expect(bankMonthlyTotals(rows,date)).toEqual({income:1000,expenses:250})
 expect(bankHistory(rows,71,1750,59).at(-1)?.balance).toBe(1750)
})
