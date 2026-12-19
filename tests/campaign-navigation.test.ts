import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'

function fixture(hash=''){
 const watchers:any[]=[],listeners:Record<string,any>={},pushes:string[]=[],scrolls:number[]=[]
 const game={value:null as any},tab={value:'overview'},sections={value:{} as Record<string,string>},financeSection={value:'summary'},financeOpen={value:false}
 const window={location:{hash,pathname:'/',search:''},history:{state:null as any,pushState:(state:any,_b:any,url:string)=>{window.history.state=state;pushes.push(url);window.location.hash=url.includes('#')?url.slice(url.indexOf('#')):''},replaceState:(state:any,_b:any,url:string)=>{window.history.state=state;window.location.hash=url.includes('#')?url.slice(url.indexOf('#')):''}},addEventListener:(name:string,fn:any)=>listeners[name]=fn,removeEventListener:()=>{}}
 const scrollContainer={value:{scrollTop:0,scrollTo:({top}:any)=>{scrolls.push(top);scrollContainer.value.scrollTop=top}}}
 const source=readFileSync('apps/web/composables/useCampaignRoutes.ts','utf8').replace('export function','function')
 const ctx:any={exports:{},window,watch:(sources:any,fn:any)=>watchers.push({sources,fn}),nextTick:async()=>{},onBeforeUnmount:()=>{}}
 runInNewContext(ts.transpileModule(source+';globalThis.setup=useCampaignRoutes',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx)
 const restore=ctx.setup({game,tab,sections,financeSection,financeOpen,scrollContainer,select:async(id:string)=>{game.value={id};return true},home:async()=>{game.value=null}})
 return {game,tab,sections,financeSection,financeOpen,scrollContainer,window,pushes,scrolls,restore,move:()=>watchers[0].fn(),pop:()=>listeners.popstate()}
}
it('navegação: link direto abre companhia e subseção, sem criar entrada extra',async()=>{
 const h=fixture('#/campaign/g/company/operators/recruitment');await h.restore()
 expect(h.game.value.id).toBe('g');expect(h.tab.value).toBe('operators');expect(h.sections.value.operators).toBe('recruitment');expect(h.pushes).toHaveLength(0)
})
it('navegação: Voltar restaura seção e rolagem da tela anterior',async()=>{
 const h=fixture('#/campaign/g/company/operators/recruitment');await h.restore();h.scrollContainer.value.scrollTop=420
 h.tab.value='contracts';await h.move();expect(h.window.location.hash).toBe('#/campaign/g/missions/contracts');expect(h.scrollContainer.value.scrollTop).toBe(0)
 h.window.location.hash='#/campaign/g/company/operators/recruitment';await h.pop()
 expect(h.tab.value).toBe('operators');expect(h.scrollContainer.value.scrollTop).toBe(420);expect(h.pushes).toHaveLength(1)
})
it('navegação: raiz volta às campanhas e finanças restaura livro-razão',async()=>{
 const h=fixture('#/campaign/g/company/finance/ledger');await h.restore();expect(h.financeSection.value).toBe('ledger')
 h.window.location.hash='';await h.pop();expect(h.game.value).toBeNull()
})

it('banco abre sobre a seção atual e trocar de aba mantém uma única entrada no histórico',async()=>{
 const h=fixture('#/campaign/g/missions/contracts');await h.restore()
 h.scrollContainer.value.scrollTop=364;h.financeOpen.value=true;await h.move()
 expect(h.tab.value).toBe('contracts');expect(h.scrollContainer.value.scrollTop).toBe(364)
 expect(h.window.history.state.operatorsFinance).toBe(true)
 h.financeSection.value='ledger';await h.move()
 expect(h.window.location.hash).toBe('#/campaign/g/company/finance/ledger');expect(h.pushes).toHaveLength(1)
 h.window.location.hash='#/campaign/g/missions/contracts';await h.pop()
 expect(h.financeOpen.value).toBe(false);expect(h.scrollContainer.value.scrollTop).toBe(364)
})
it('o link direto do extrato abre sobre o comando e fecha para a rota da campanha',async()=>{
 const h=fixture('#/campaign/g/company/finance/ledger');await h.restore()
 expect(h.financeOpen.value).toBe(true);expect(h.financeSection.value).toBe('ledger');expect(h.tab.value).toBe('overview')
 h.financeOpen.value=false;await h.move()
 expect(h.window.location.hash).toBe('#/campaign/g/command');expect(h.pushes).toHaveLength(0)
})
it('sede: ficha usa histórico e restaura a posição da lista ao voltar',async()=>{
 const h=fixture('#/campaign/g/company/logistics/headquarters')
 await h.restore()
 h.scrollContainer.value.scrollTop=560
 h.sections.value.infrastructure='facilityinfirmary'
 await h.move()
 expect(h.window.location.hash).toBe('#/campaign/g/company/logistics/facilityinfirmary')
 expect(h.scrollContainer.value.scrollTop).toBe(0)
 h.window.location.hash='#/campaign/g/company/logistics/headquarters'
 await h.pop()
 expect(h.sections.value.infrastructure).toBe('headquarters')
 expect(h.scrollContainer.value.scrollTop).toBe(560)
})

it('Operadores abre candidatos sem vínculos e preserva destinos explícitos',()=>{
 const page=readFileSync('apps/web/pages/index.vue','utf8')
 const source=page.slice(page.indexOf('function navigate('),page.indexOf('\nwatch(tab,'))
 const context:any={agendaContractId:{value:''},agendaFocus:()=>{},lastArea:{value:{}},sectionRoutes:{value:{}},personnelSummary:{value:{employed:0}},personnelDestination:{value:null},tab:{value:'overview'}}
 runInNewContext(ts.transpileModule(source+';globalThis.navigate=navigate',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context)
 context.navigate('operators')
 expect(context.personnelDestination.value.section).toBe('recruitment')
 expect(context.sectionRoutes.value.operators).toBe('recruitment')
 context.navigate('operators','squads')
 expect(context.personnelDestination.value.section).toBe('roster')
 context.personnelSummary.value.employed=1
 context.navigate('operators')
 expect(context.personnelDestination.value.section).toBe('roster')
 context.navigate('operators','recruitment')
 expect(context.personnelDestination.value.section).toBe('recruitment')
})

it('link antigo de decisões abre as missões em andamento',async()=>{
 const h=fixture('#/campaign/g/missions/operations/decisions');await h.restore()
 expect(h.tab.value).toBe('operations')
 expect(h.sections.value.operations).toBe('missions')
 expect(h.scrollContainer.value.scrollTop).toBe(0)
})

it('link antigo de equipes abre o efetivo',async()=>{
 const h=fixture('#/campaign/g/company/operators/squads');await h.restore()
 expect(h.tab.value).toBe('operators')
 expect(h.sections.value.operators).toBe('roster')
})
