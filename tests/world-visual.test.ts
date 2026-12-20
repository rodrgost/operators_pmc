import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc'
import { estimateHistory, estimateTrend, rankRivals } from '../apps/web/utils/worldPresentation.ts'

describe('Dossiês do mundo', () => {
  it('preserva faixas de inteligência e ordena boletins cronologicamente', () => {
    const bulletin = { collectedTurn: 5, indicators:{ security:{min:60,max:75} }, history:[
      {turn:4, indicators:{security:{min:50,max:70}}},
      {turn:1, indicators:{security:{min:30,max:45}}},
      {turn:5, indicators:{security:{min:0,max:1}}}
    ]}
    const points = estimateHistory(bulletin,'security')
    expect(points).toEqual([{turn:1,min:30,max:45},{turn:4,min:50,max:70},{turn:5,min:60,max:75}])
    expect(estimateTrend(points)).toBe('Faixa em alta')
    expect(estimateTrend(points.slice(1))).toBe('Faixas sobrepostas')
    expect(estimateTrend([...points].reverse())).toBe('Faixa em queda')
    expect(estimateHistory(bulletin,'economy')).toEqual([])
    expect(estimateTrend([])).toBe('Histórico insuficiente')
  })
  it('ordena por reputação, preservando empates e a lista de origem', () => {
    const rows = [{id:'b',name:'Bravo',reputation:80},{id:'c',name:'Charlie',reputation:30},{id:'a',name:'Alpha',reputation:80}]
    expect(rankRivals(rows).map(({rival,rank})=>[rival.id,rank])).toEqual([['a',1],['b',1],['c',3]])
    expect(rows.map(row=>row.id)).toEqual(['b','c','a'])
    expect(rankRivals([])).toEqual([])
  })
  for(const filename of ['apps/web/components/WorldPanel.vue','apps/web/components/EstimateBar.vue']){
    it('compila '+filename,()=>{
      const {descriptor,errors}=parse(readFileSync(filename,'utf8'),{filename})
      expect(errors).toEqual([])
      expect(()=>compileScript(descriptor,{id:filename,inlineTemplate:true,fs:{fileExists:existsSync,readFile:p=>readFileSync(p,'utf8')}})).not.toThrow()
      for(const style of descriptor.styles)expect(compileStyle({source:style.content,filename,id:filename,scoped:style.scoped}).errors).toEqual([])
    })
  }
  it('mantém destinos da agenda, origem dos eventos e estimativas financeiras',()=>{
    const source=readFileSync('apps/web/components/WorldPanel.vue','utf8')
    expect(source).toContain("'intelligence-region-'+dossier.id")
    expect(source).toContain("emit('open-contracts',dossier.id)")
    expect(source).toContain('cause(event.originId,dossier.id)')
    expect(source).toContain('r.financialCondition')
    expect(source).not.toContain('budget_cents')
  })
})
