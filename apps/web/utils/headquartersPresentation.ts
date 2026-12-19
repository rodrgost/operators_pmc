// Presentation-only helpers. Never use these values to validate game actions.
export function meterRatio(value: number, maximum: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(maximum) || maximum <= 0) return 0
  return Math.max(0, Math.min(1, value / maximum))
}

export function levelSegments(level: number, maximum = 5): boolean[] {
  const count = Number.isFinite(maximum) ? Math.min(20, Math.max(0, Math.floor(maximum))) : 0
  return Array.from({ length: count }, (_, index) => index + 1 <= level)
}

export function comparisonRatios(current: number, next: number): [number, number] {
  const maximum = Math.max(current, next, 0)
  return [meterRatio(current, maximum), meterRatio(next, maximum)]
}

export interface CapacityMetric {
  label: string
  value: number
  maximum: number
  tone?: 'normal' | 'warning' | 'danger'
}

export interface UpgradeMetric {
  label: string
  current: string | number
  next: string | number
  // Optional numeric values on the same scale; labels may contain units.
  currentValue?: number
  nextValue?: number
}
