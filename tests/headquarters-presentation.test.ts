import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc'
import { comparisonRatios, levelSegments, meterRatio } from '../apps/web/utils/headquartersPresentation.ts'

describe('Indicadores visuais da sede', () => {
  it('preserva a proporção e limita somente a largura gráfica', () => {
    expect(meterRatio(3, 6)).toBe(.5)
    expect(meterRatio(0, 6)).toBe(0)
    expect(meterRatio(7, 6)).toBe(1)
    expect(meterRatio(-1, 6)).toBe(0)
    expect(meterRatio(0, 0)).toBe(0)
    expect(meterRatio(1, NaN)).toBe(0)
    expect(meterRatio(Infinity, 6)).toBe(0)
  })

  it('mostra nível zero, intermediário e máximo sem alterar os níveis do jogo', () => {
    expect(levelSegments(0)).toEqual([false, false, false, false, false])
    expect(levelSegments(2)).toEqual([true, true, false, false, false])
    expect(levelSegments(5)).toEqual([true, true, true, true, true])
  })

  it('compara as duas barras em uma escala comum, inclusive reduções e zeros', () => {
    expect(comparisonRatios(6, 12)).toEqual([.5, 1])
    expect(comparisonRatios(8, 4)).toEqual([1, .5])
    expect(comparisonRatios(0, 0)).toEqual([0, 0])
  })
})

const components = [
  'FacilityCard', 'FacilityHeader', 'LevelIndicator', 'CapacityBar',
  'FacilityUpgradeDrawer', 'UpgradeComparison', 'ResourceArtwork', 'ConditionIndicator',
  'MetricBar', 'ResourceCard', 'MissionThumbnail',
]

describe('Componentes compartilhados da sede', () => {
  for (const name of components) {
    it(name+' compila script, template e estilos locais', () => {
      const filename = 'apps/web/components/'+name+'.vue'
      const source = readFileSync(filename, 'utf8')
      const { descriptor, errors } = parse(source, { filename })
      expect(errors).toEqual([])
      expect(() => compileScript(descriptor, { id: name, inlineTemplate: true, fs: { fileExists: existsSync, readFile: path => readFileSync(path, 'utf8') } })).not.toThrow()
      for (const style of descriptor.styles) {
        expect(style.scoped).toBe(true)
        expect(compileStyle({ source: style.content, filename, id: 'data-v-'+name, scoped: true }).errors).toEqual([])
      }
    })
  }

  it('não introduz comandos de negócio nos componentes visuais', () => {
    for (const name of components) {
      const source = readFileSync('apps/web/components/'+name+'.vue', 'utf8')
      expect(source).not.toMatch(/\$fetch|\/api\/v1|stateVersion|requestId/)
    }
  })
})
