import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc'
const read = (path:string) => readFileSync(path, 'utf8')

describe('Regressões de estrutura responsiva', () => {
  for(const name of ['pages/index.vue','components/FocusDialog.vue','components/CommandCountryContext.vue','components/PersonnelPanel.vue','components/OperationsPanel.vue']){
    it('compila '+name,()=>{
      const filename='apps/web/'+name
      const {descriptor,errors}=parse(read(filename),{filename})
      expect(errors).toEqual([])
      expect(()=>compileScript(descriptor,{id:name,inlineTemplate:true,fs:{fileExists:existsSync,readFile:p=>readFileSync(p,'utf8')}})).not.toThrow()
      for(const style of descriptor.styles)expect(compileStyle({source:style.content,filename,id:name,scoped:style.scoped}).errors).toEqual([])
    })
  }
  it('mantém rolagem da campanha independente dos controles fixos',()=>{
    const css=read('apps/web/assets/main.css')
    expect(css).toContain('grid-template-areas:"account" "campaign" "turn" "navigation"')
    expect(css).toContain('height:100dvh')
    expect(css).toMatch(/\.planned-shell>\.campaign-scroll\{[^}]*min-height:0;[^}]*overflow:auto;/s)
    const source=read('apps/web/pages/index.vue')
    expect(source).toContain('--command-content-inset:var(--mobile-gutter)')
    expect(source).toContain('scroll-snap-align:start')
    expect(source).toContain('.world-scroll-snap:has(.country-details[open])')
    expect(source).toContain('.personnel-scroll-snap:has(.is-history-open)')
    expect(source).not.toContain('block-size:50cqh')
  })
  it('mantém modais com conteúdo rolável e ações acessíveis em altura curta',()=>{
    const source=read('apps/web/components/FocusDialog.vue')
    expect(source).toContain('overflow:auto;overscroll-behavior:contain')
    expect(source).toContain('max-height:420px')
    expect(source).toContain('min-height:var(--control-compact-size)')
    expect(source).toContain('env(safe-area-inset-bottom,0px)')
    expect(source).toContain('previousFocus.focus({preventScroll:true})')
  })
  it('adapta navegação, preparação e histórico a telas estreitas sem ocultar texto',()=>{
    const mobile=read('apps/web/assets/command-mobile.css')
    expect(mobile).toContain('@media(max-width:360px)')
    expect(mobile).toContain('grid-template-columns:minmax(66px,26%) minmax(0,1fr)')
    const ops=read('apps/web/components/OperationsPanel.vue')
    expect(ops).toContain('.mission-planner .preparation-nav{grid-template-columns:repeat(2,minmax(0,1fr))}')
    expect(ops).toContain('.contract-card-open{max-width:100%;white-space:normal;overflow-wrap:anywhere;')
    const people=read('apps/web/components/PersonnelPanel.vue')
    expect(people).toContain('prefers-reduced-motion:reduce')
    expect(people).toContain('.dossier-back{overflow:auto;overscroll-behavior-y:contain}')
    expect(people).toContain('.dossier-mission>button{grid-column:1;grid-row:auto}')
  })
})
