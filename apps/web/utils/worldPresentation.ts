import worldRules from '../../../packages/rules/world.json' with {type:'json'}

export const rivalOfferGraceTurns = worldRules.offerGraceTurns

export type PublicEstimate = { min: number; max: number }
type Bulletin = { collectedTurn: number; indicators: Record<string, PublicEstimate>; history: { turn: number; indicators: Record<string, PublicEstimate> }[] }

export function estimateHistory(bulletin: Bulletin | undefined, topic: string) {
  if (!bulletin?.indicators[topic]) return []
  return [...bulletin.history.filter(entry => entry.turn < bulletin.collectedTurn && entry.indicators[topic]),
    { turn: bulletin.collectedTurn, indicators: bulletin.indicators }]
    .sort((a,b) => a.turn - b.turn)
    .map(entry => ({ turn: entry.turn, ...entry.indicators[topic]! }))
}

export function estimateTrend(points: PublicEstimate[]) {
  if (points.length < 2) return 'Histórico insuficiente'
  const first = points[0]!, last = points.at(-1)!
  if (last.min > first.max) return 'Faixa em alta'
  if (last.max < first.min) return 'Faixa em queda'
  return 'Faixas sobrepostas'
}

export function rankRivals<T extends { id: string; name: string; reputation: number }>(rivals: T[]) {
  const ordered = [...rivals].sort((a, b) => b.reputation - a.reputation || a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id))
  return ordered.map((rival) => ({ rival, rank: ordered.findIndex(other => other.reputation === rival.reputation) + 1 }))
}
