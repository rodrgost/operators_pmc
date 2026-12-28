<script setup lang="ts">
import { estimateHistory, estimateTrend, rankRivals } from "../utils/worldPresentation"
import worldRules from '../../../packages/rules/world.json' with {type:'json'}
const props=defineProps<{game:any;inCommand?:boolean}>(),emit=defineEmits(['open-contracts','changed','processing'])
const dateAt=(turn:number|null|undefined,includeYear=false)=>formatCampaignTurn(props.game,turn,includeYear)
const navigationNews=useNavigationNews()
const data=ref<any>(null),error=ref(''),loading=ref(false),details=ref<Record<string,any>>({}),older=ref<Record<string,any[]>>({}),offset=ref<Record<string,number>>({})
const context=useState<Record<string,string>>('world-region',()=>({})),selected=computed({get:()=>context.value[props.game.id]||'karsen',set:(v:string)=>context.value={...context.value,[props.game.id]:v}})
const section=ref('regions'),locationOpen=ref(false)
const rivals=computed(()=>rankRivals<{id:string;name:string;reputation:number;activeJobs:number;capacity:number;completed:number;failed:number;financialCondition:string}>(data.value?.rivals??[]))
const focus=useState<Record<string,string>>('world-event',()=>({}))
const region=computed(()=>data.value?.regions.find((r:any)=>r.id===selected.value)??data.value?.regions.find((r:any)=>r.countryId===selected.value))
const country=computed(()=>data.value?.countries.find((c:any)=>c.id===(region.value?.countryId??selected.value)))
const visibleRegions=computed(()=>data.value?.regions.filter((r:any)=>r.countryId===country.value?.id)||[])
const conflictsByRegion=computed(()=>{
 const byRegion=new Map<string,any[]>()
 for(const conflict of data.value?.conflicts??[]){
  const list=byRegion.get(conflict.regionId)??[]
  list.push(conflict)
  byRegion.set(conflict.regionId,list)
 }
 return byRegion
})
const types:any={government:'Governo',corporation:'Corporação',armed_faction:'Facção',civil:'Organização civil',rival_pmc:'PMC rival'},status:any={active:'Em andamento',completed:'Encerrado',resolved:'Resolvido'}
const base=()=>'/api/v1/games/'+props.game.id+'/world'
async function refresh(){loading.value=true;error.value='';try{data.value=await $fetch(base());older.value={};offset.value={};details.value={};if(focus.value[props.game.id]){await cause(focus.value[props.game.id]);focus.value={...focus.value,[props.game.id]:''}}}catch(e:any){error.value=e.data?.message||'Não foi possível carregar o mundo.'}finally{loading.value=false}}
function countryNews(country:any){
 return country?.regions.some((region:any)=>navigationNews.status(props.game.id,'world.regions.'+region.id)==='new')?'new':''
}
function selectCountry(countryId:string){selected.value=countryId;locationOpen.value=false}
async function history(regionId:string){try{const rows=await $fetch<any[]>(base()+'/regions/'+regionId+'/history?offset='+(offset.value[regionId]||0)+'&limit=20');older.value[regionId]=[...(older.value[regionId]||[]),...rows];offset.value[regionId]=(offset.value[regionId]||0)+rows.length}catch{error.value='Não foi possível carregar o histórico.'}}
async function cause(id:string,regionId=selected.value){section.value='regions';try{details.value[regionId]=await $fetch(base()+'/events/'+id)}catch{error.value='Não foi possível carregar a origem.'}}
function regionNews(regionId:string){return older.value[regionId]?.length?older.value[regionId]:data.value.history.filter((e:any)=>e.regionId===regionId)}
function countrySummary(dossier:any){
 const bilateral=country.value?.diplomacy?.find((relation:any)=>relation.relationship==='Em conflito');
 if(bilateral)return 'Conflito com '+bilateral.name+'. A área afetada é '+bilateral.conflictLocation+'. Confira as condições dos contratos nessa área.';
 if((conflictsByRegion.value.get(dossier.id)??[]).some(conflict=>conflict.status==='active'))return 'Há um conflito em andamento no país. Confira o risco antes de aceitar um contrato.';
 const indicators=dossier.publicIndicators?.indicators;
 if(indicators?.security?.max<=45)return 'O boletim indica segurança baixa. Contratos novos podem exigir mais preparo.';
 if(indicators?.tension?.min>=60)return 'O boletim indica tensão alta. Novos contratos podem ter risco maior.';
 const strained=country.value?.diplomacy?.find((relation:any)=>['Tensa','Hostil'].includes(relation.relationship));
 return strained?'A relação com '+strained.name+' está '+strained.relationship.toLowerCase()+'. Consulte as notícias do país para acompanhar mudanças.':'Nenhum conflito ativo aparece no boletim do país.';
}
const metrics=[
 {id:'stability',name:'Estabilidade',description:'Continuidade política e institucional'},
 {id:'security',name:'Segurança',description:'Condições de segurança para operações na área'},
 {id:'economy',name:'Economia',description:'Atividade comercial e capacidade financeira local'},
 {id:'tension',name:'Tensão',description:'Pressão política e risco de agravamento de crises'},
]
const samples=(dossier:any,topic:string)=>estimateHistory(dossier.publicIndicators,topic)
const trend=(dossier:any,topic:string)=>estimateTrend(samples(dossier,topic))
watch(()=>focus.value[props.game.id],async id=>{if(id&&data.value&&!loading.value){await cause(id);focus.value={...focus.value,[props.game.id]:''}}})
watch(selected,()=>{details.value={};older.value={};offset.value={}})
watch(()=>[props.game.id,props.game.stateVersion],refresh)
onMounted(refresh)

</script>
<template><div class="world-panel">
 <div v-if="error" class="error" role="alert">{{error}} <button class="secondary action-block" @click="refresh">Tentar novamente</button></div>
 <p v-if="loading&&!data" role="status">Carregando países…</p>
 <template v-if="data">
  <SectionNav :game-id="game.id" :scope="inCommand?undefined:'world'" v-model="section" :label="inCommand?'Dossiês disponíveis':'Seções do mundo'" :items="[['regions',inCommand?'País':'Países'],['rivals','PMCs rivais'],['organizations','Organizações']]" />
  <div v-show="section==='regions'" class="country-view">
   <div v-if="!inCommand" class="world-location">
    <div class="country-actions action-row">
     <button type="button" class="secondary location-toggle" :aria-expanded="locationOpen" aria-controls="world-location-options" @click="locationOpen=!locationOpen">
      <strong>{{country?.name||'Selecionar país'}}<NavigationBadge :status="countryNews(country)" /></strong><span aria-hidden="true">{{locationOpen?'▴':'▾'}}</span>
     </button>
     <button v-if="region" type="button" class="primary country-contracts" @click="emit('open-contracts',region.id)">Ver contratos</button>
    </div>
    <div v-show="locationOpen" id="world-location-options" class="country-list">
     <div v-for="c in data.countries" :key="c.id" class="country-group">
      <button type="button" class="country-option" :class="{selected:country?.id===c.id}" :aria-pressed="country?.id===c.id" @click="selectCountry(c.id)">
       <OrganizationEmblem :id="c.id" /><strong>{{c.name}}<NavigationBadge :status="countryNews(c)" /></strong><span class="selection-mark" aria-hidden="true">{{country?.id===c.id?'✓':''}}</span>
      </button>
     </div>
    </div>
   </div>
   <div class="world-dossiers">
   <section v-for="dossier in visibleRegions" :key="dossier.id" class="panel visual-panel country-dossier" :class="{'world-region-snap':section==='regions'}" :aria-label="'Dossiê de '+dossier.name">
    <div class="country-summary dossier-heading">
     <OrganizationEmblem v-if="country" :id="country.id" />
     <div>
      <h2>{{dossier.name}}<NavigationBadge :status="navigationNews.status(game.id,'world.regions.'+dossier.id)" /></h2>
      <p>Controle · {{dossier.controllerName}}</p>
      
     </div>
    </div>
    <p class="country-assessment">{{countrySummary(dossier)}}</p>
    <details v-if="dossier.publicIndicators" open :id="'intelligence-region-'+dossier.id" class="public-indicators card-details">
     <summary>Indicadores públicos</summary>
     <p>Estimativas públicas · {{dateAt(dossier.publicIndicators.collectedTurn,true)}}</p>
     <div class="indicator-grid">
      <article v-for="metric in metrics" :key="metric.id">
       <EstimateBar v-if="dossier.publicIndicators.indicators[metric.id]" compact :label="metric.name" :min="dossier.publicIndicators.indicators[metric.id].min" :max="dossier.publicIndicators.indicators[metric.id].max" :inverse="metric.id==='tension'" />
       <div v-else class="missing-indicator">{{metric.name}} · Sem estimativa</div>
       <p class="indicator-trend">{{trend(dossier,metric.id)}}</p>
      </article>
     </div>
     <details class="card-details country-details">
      <summary>Histórico de boletins públicos</summary>
      <p>Faixas de 0 a 100. Valores maiores são favoráveis, exceto na tensão. A variação só é indicada quando as faixas inicial e final não se sobrepõem.</p>
      <section v-for="metric in metrics" :key="metric.id" class="indicator-history">
       <h3>{{metric.name}}</h3>
       <div v-for="point in samples(dossier,metric.id)" :key="point.turn" class="indicator-point">
        <EstimateBar compact :label="dateAt(point.turn)" :min="point.min" :max="point.max" :inverse="metric.id==='tension'" />
       </div>
      </section>
     </details>
    </details>
    <details v-if="country?.diplomacy?.length" class="card-details country-details">
     <summary>Relações entre países</summary>
     <article v-for="relation in country.diplomacy" :key="relation.countryId" class="mission-report">
      <h3>{{relation.name}} · {{relation.relationship}}</h3>
      <p v-if="relation.conflictLocation">Área afetada · {{relation.conflictLocation}}</p>
      <button v-if="relation.causeId" type="button" class="secondary" @click="cause(relation.causeId,dossier.id)">Consultar origem</button>
     </article>
    </details>
    <details class="card-details country-details">
     <summary>Presença e conflitos</summary>
     <div>
      <p>Presença estimada · influência local</p>
      <div v-for="presence in dossier.presence" :key="presence.organizationId">
       <div class="presence-row"><OrganizationEmblem :id="presence.organizationId" /><MetricBar :label="presence.name" :value="presence.estimatedShare" :maximum="100" :display-value="'≈ '+presence.estimatedShare+'%'" /></div>
      </div>
     </div>
     <article v-for="conflict in conflictsByRegion.get(dossier.id)??[]" :key="conflict.id" class="mission-report">
      <h3>Conflito {{status[conflict.status]?.toLowerCase()||''}} · intensidade {{conflict.intensity.toLowerCase()}}</h3>
      <p>Desde {{dateAt(conflict.startedTurn,true)}} · {{conflict.participants.map((participant:any)=>participant.name).join(' × ')}}</p>
      <button type="button" class="secondary action-block" @click="cause(conflict.causeId,dossier.id)">Consultar origem</button>
     </article>
    </details>
    <details class="card-details country-details">
     <summary>Acontecimentos do país</summary>
     <p v-if="!regionNews(dossier.id).length">Nenhuma notícia recente.</p>
     <article v-for="event in regionNews(dossier.id)" :key="event.id" class="mission-report">
      <span class="report-meta">{{dateAt(event.createdTurn,true)}} · {{status[event.status]||event.status}}</span>
      <p>{{event.summary}}</p>
      <div class="personnel-actions">
       <button v-if="event.originId" type="button" class="secondary" @click="cause(event.originId,dossier.id)">Consultar causa</button>
       <button v-if="event.contractId" type="button" class="secondary" @click="emit('open-contracts',dossier.id)">Ver contratos relacionados</button>
      </div>
     </article>
     <button type="button" class="secondary action-block" @click="history(dossier.id)">{{offset[dossier.id]?'Carregar mais notícias':'Consultar histórico do país'}}</button>
    </details>
    <FocusDialog v-if="details[dossier.id]" title="Origem do acontecimento" :busy="loading" :error="error" @close="delete details[dossier.id]">
     <article class="world-cause">
      <p class="report-meta">{{dateAt(details[dossier.id].createdTurn,true)}}</p>
      <p>{{details[dossier.id].summary}}</p>
      <button v-if="details[dossier.id].originId" type="button" class="secondary action-block" @click="cause(details[dossier.id].originId,dossier.id)">Consultar causa anterior</button>
     </article>
    </FocusDialog>
   </section>
   </div>
  </div>
 <template v-if="section==='rivals'">
  <section class="world-section-heading">
   <h2>Ranking de reputação</h2>
   <p>Rivais disputam ofertas disponíveis após {{formatCampaignDuration(worldRules.offerGraceTurns)}} de exposição. Contratos já aceitos pela companhia ficam protegidos.</p>
   <p>Condição financeira estimada, sem acesso aos saldos.</p>
  </section>
  <div class="world-card-grid">
   <article v-for="{rival:r,rank} in rivals" :key="r.id" class="panel visual-panel dossier-card">
    <header class="dossier-heading"><OrganizationEmblem :id="r.id" /><div><h3>{{r.name}}</h3><p>{{rank}}º lugar · Reputação</p></div></header>
    <MetricBar label="Reputação" :value="r.reputation" :maximum="100" :display-value="r.reputation+' / 100'" size="standard" />
    <CapacityBar label="Operações em andamento" :value="r.activeJobs" :maximum="r.capacity" />
    <div class="rival-results">
     <span><strong>{{r.completed}}</strong> Concluídas</span>
     <span><strong>{{r.failed}}</strong> Fracassadas</span>
    </div>
    <div class="dossier-fact"><span>Situação financeira estimada</span><strong :class="{'financial-warning':r.financialCondition==='Pressionada','financial-positive':r.financialCondition==='Confortável'}">{{r.financialCondition}}</strong></div>
   </article>
   <p v-if="!rivals.length">Nenhuma PMC rival registrada.</p>
  </div>
 </template>
 <template v-if="section==='organizations'">
  <div class="world-card-grid">
   <article v-for="o in data.organizations" :key="o.id" class="panel visual-panel dossier-card">
    <header class="dossier-heading"><OrganizationEmblem :id="o.id" /><div><h3>{{o.name}}</h3><p>{{types[o.type]||o.type}}</p></div></header>
    <div class="dossier-fact"><span>Relação com sua companhia</span><strong>{{o.companyRelation}}</strong></div>
    <div class="organization-goal"><span>Objetivo</span><p>{{o.goal}}</p></div>
    <details class="card-details country-details">
     <summary>Relações diplomáticas estimadas</summary>
     <p v-if="!o.relations.length">Nenhuma relação registrada.</p>
     <div v-for="r in o.relations" :key="r.organizationId" class="diplomatic-row"><OrganizationEmblem :id="r.organizationId" /><div><strong>{{r.name}}</strong><p>{{r.relationship}}</p></div></div>
    </details>
   </article>
   <p v-if="!data.organizations.length">Nenhuma organização registrada.</p>
  </div>
 </template>
 </template></div></template>
<style scoped>
.country-view{display:grid;gap:var(--space-3)}
.country-actions{align-items:stretch;gap:var(--space-2)}
@media(min-width:641px){.country-actions{display:grid;grid-template-columns:minmax(0,1fr) auto}}
.country-actions .location-toggle,.country-contracts{min-height:48px;margin:0;padding:8px 12px}
.country-view .country-list{margin:var(--space-2) 0 0}
.world-dossiers{display:grid;gap:var(--space-3);min-width:0}
.country-dossier{padding:var(--space-4);margin:0}
.dossier-heading{display:flex;align-items:center;gap:var(--space-3);min-width:0}
.dossier-heading :deep(.organization-emblem){width:64px;height:48px;flex:none;margin:0;background:var(--command-raised);border:1px solid var(--command-line)}
.dossier-heading>div{min-width:0;overflow-wrap:anywhere}
.dossier-heading h2,.dossier-heading h3{margin:0 0 var(--space-1)}
.dossier-heading p,.world-section-heading p,.indicator-trend,.indicator-history p{font-size:var(--text-caption);color:var(--color-text-muted)}
.country-assessment{font-size:var(--text-body);margin:var(--space-3) 0;padding-inline-start:var(--space-3);border-inline-start:2px solid var(--command-accent)}
.country-details>summary{font-weight:600}
.country-details .report-meta{font-size:var(--text-caption);color:var(--command-info)}
.world-cause>p+p,.world-cause>button{margin-top:var(--space-3)}
.presence-row{display:grid;grid-template-columns:32px minmax(0,1fr);gap:var(--space-2);align-items:center;padding-block:var(--space-2)}
.presence-row :deep(.organization-emblem),.diplomatic-row :deep(.organization-emblem){width:32px;height:24px;margin:0}
.presence-row:not(:has(img))>.visual-meter{grid-column:2}
.indicator-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-3);margin-block:var(--space-3)}
.indicator-grid article{min-width:0;border-block-start:1px solid var(--command-line);padding-block:var(--space-2)}
.indicator-trend{margin-top:var(--space-2)}
.missing-indicator{font-size:var(--text-caption)}
.indicator-history{margin-block:var(--space-3)}
.indicator-history h3{margin-bottom:var(--space-1)}
.indicator-point{margin-top:var(--space-3)}
.world-section-heading{margin:var(--space-3) 0}
.world-section-heading p{margin-top:var(--space-1)}
.world-card-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3);min-width:0}
.dossier-card{display:grid;gap:var(--space-3);margin:0;min-width:0;padding:var(--space-4)}
.dossier-fact,.rival-results{display:flex;justify-content:space-between;flex-wrap:wrap;gap:var(--space-2);font-size:var(--text-caption);color:var(--color-text-muted);border-top:1px solid var(--command-line);padding-top:var(--space-2)}
.dossier-fact strong,.rival-results strong{color:var(--color-text);font-variant-numeric:tabular-nums}
.dossier-fact .financial-warning{color:var(--command-warning)}
.dossier-fact .financial-positive{color:var(--command-accent)}
.organization-goal>span{font-size:var(--text-caption);color:var(--color-text-muted)}
.organization-goal p{font-size:var(--text-body)}
.diplomatic-row{display:flex;gap:var(--space-2);align-items:center;padding-block:var(--space-2);border-bottom:1px solid var(--command-line);font-size:var(--text-caption)}
.diplomatic-row>div{min-width:0;overflow-wrap:anywhere}
.diplomatic-row p{color:var(--color-text-muted)}
.dossier-card>.card-details{margin:0}
@media(max-width:380px){.indicator-grid{grid-template-columns:minmax(0,1fr)}}
@media(min-width:850px){.world-card-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
