<script setup lang="ts">
import {indicatorHelp} from '../utils/indicatorHelp'
import {intelligenceTopicLabels as labels} from '../../../packages/rules/intelligence-labels'
const {feedbackTarget,captureAction}=useActionFeedback()
const props=defineProps<{game:any;targetType:string;targetId:string;compact?:boolean;operationalOnly?:boolean}>(),emit=defineEmits(['changed','processing'])
const data=ref<any>(null),error=ref(''),busy=ref(false),history=ref<any[]>([]),offset=ref(0),expanded=ref(false)
const levels=['Desconhecido','Preliminar','Verificado','Detalhado']
const commandStore=useState<Record<string,any>>('intelligence-commands',()=>({})),pending=computed({get:()=>commandStore.value[props.game.id]??null,set:(v:any)=>commandStore.value={...commandStore.value,[props.game.id]:v}}),locked=computed(()=>busy.value||!!pending.value)
const base=()=>'/api/v1/games/'+props.game.id+'/intelligence',query=()=>'?targetType='+props.targetType+'&targetId='+encodeURIComponent(props.targetId)
function activeAnalysis(topic:string){
 return data.value?.analyses.find((job:any)=>(topic==='operational'?job.operational:!job.operational&&job.topic===topic)&&['scheduled','pending'].includes(job.status))
}
const newsScope=computed(()=>props.targetType==='region'?'world.regions.'+props.targetId:'contracts.'+props.targetId)
const topics=computed(()=>Object.values(data.value?.topics??{}).map((topic:any)=>{
 const report=topic.sources?.find((source:any)=>source.source==='analysis')
 return {...topic,activeAnalysis:activeAnalysis(topic.topic),analysisReport:report?.id!==topic.recordId?report:null}
}))
function topicSummary(topic:any){
 const action=props.targetType==='contract'?' Se isso pesar na sua decisão, revise o plano antes de mobilizar.':' Consulte o boletim público antes de escolher uma operação.';
 if(topic.conflicting)return 'As fontes divergem. A situação ainda não está confirmada.'+action;
 if(!topic.estimate||!topic.confidence)return 'Ainda faltam dados para avaliar '+labels[topic.topic].toLowerCase()+'.';
 if(topic.stale)return 'A estimativa de '+labels[topic.topic].toLowerCase()+' está desatualizada.'+action;
 const {min,max}=topic.estimate;
 const label=labels[topic.topic];
 const tone=min>=65?'elevada':max<=35?'baixa':'incerta';
 const qualifier=topic.confidence<60?'Os dados preliminares indicam ':'A estimativa disponível indica ';
 return qualifier+label.toLowerCase()+' '+(label==='Risco'?({elevada:'elevado',baixa:'baixo',incerta:'incerto'}[tone]):tone)+'.'+
  (props.targetType==='contract'&&max>=65?action:'');
}
const money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD'}).format(n/100)
let refreshSerial=0
async function refresh(){const serial=++refreshSerial,scope=base()+query();try{const next=await $fetch<any>(scope+'&limit=10');if(serial!==refreshSerial||scope!==base()+query())return false;data.value=next;history.value=data.value.history;offset.value=history.value.length;return true}catch(e:any){if(serial!==refreshSerial||scope!==base()+query())return false;error.value=e.data?.message||'Não foi possível carregar a inteligência.';return false}}
async function more(){try{const page=await $fetch<any>(base()+query()+'&limit=10&offset='+offset.value);history.value.push(...page.history);offset.value+=page.history.length;data.value.pagination=page.pagination}catch{error.value='Não foi possível carregar o histórico.'}}
function scheduleAnalysis(topic:string,payment?:'cash'|'contact'){
 if(locked.value||!data.value||activeAnalysis(topic))return
 return run({
  requestId:crypto.randomUUID(),
  expectedVersion:data.value.stateVersion,
  targetType:props.targetType,
  targetId:props.targetId,
  topic:payment?'risk':topic,
  ...(payment?{operational:true,payment}:{}),
 })
}
async function run(command=pending.value){
 if(busy.value||!command)return
 pending.value=command
 busy.value=true
 emit('processing',true)
 error.value=''
 let done=false
 try{
  await $fetch(base()+'/analyses',{method:'POST',body:command})
  if(!await refresh())return
  pending.value=null
  done=true
 }catch(e:any){
  if(e.status>=400&&e.status<500){pending.value=null;await refresh()}
  error.value=e.data?.message||'Falha de conexão. Repita para recuperar a mesma análise.'
 }finally{
  busy.value=false
  emit('processing',!!pending.value)
 }
 if(done)emit('changed')
}
watch(()=>[props.game.id,props.game.stateVersion,props.targetType,props.targetId],async()=>{data.value=null;await refresh()})
onMounted(async()=>{emit('processing',!!pending.value);await refresh()})
</script>
<template><section class="intel-panel" :class="{'intel-integrated':compact}" @click.capture="captureAction($event);error=''"><div v-if="!compact&&!operationalOnly" class="panel-heading"><h3>Inteligência da companhia</h3><span class="tag">ESTIMATIVAS</span></div><p v-if="!compact">Uma análise busca uma estimativa mais precisa para ajudar no planejamento. Ela não altera as condições do país nem torna a missão mais segura. Fontes podem divergir, e a informação perde confiança com o tempo.</p><details v-if="!operationalOnly" class="intel-guide"><summary>Como ler as estimativas e quando analisar?</summary><p>A faixa listrada indica a avaliação disponível, de 0 a 100. Quanto mais estreita, mais precisa é a estimativa; ela ainda pode divergir da situação real.</p><p>Confiança mede a qualidade da informação, não a chance de sucesso da missão. O nível descreve o detalhamento: preliminar, verificado ou detalhado. Mesmo uma fonte verificada pode estar desatualizada.</p><p>Considere uma análise quando a informação estiver antiga, as fontes divergirem ou a incerteza pesar na sua decisão. O relatório pode trazer uma faixa diferente da anterior.<template v-if="data"> Prazo estimado: {{formatCampaignDuration(data.analysis.turns)}}.</template></p></details><ActionFeedback :target="feedbackTarget" :section="targetType + ':' + targetId" :turn="game.currentTurn" v-model:error="error" />
 <div v-if="pending&&!busy" class="panel intel-retry"><p>Análise aguardando confirmação. Repetir mantém o mesmo pedido e débito.</p><button class="primary action-block" @click="run()">Repetir solicitação</button></div>
 <template v-if="data">
  <section v-if="data.operational" class="intel-topic">
   <h3 v-if="!operationalOnly||data.operational.report">Análise operacional<CardNews v-if="data.operational.report" :game-id="game.id" :news-key="newsScope+'.intelligence:operational'" label="Análise operacional" /></h3>
   <template v-if="data.operational.report">
    <p v-if="data.operational.report.stale">A oferta mudou desde este relatório. Sua recomendação pode estar desatualizada.</p>
    <p v-if="data.operational.report.concern==='low'">Há pouco indício de ferimentos. Se precisar priorizar espaço, avalie levar apenas os kits exigidos.</p>
    <p v-else>Há indícios de {{data.operational.report.concern==='high'?'risco elevado':'risco moderado'}} de ferimentos. Considere reservar um kit médico em boas condições para reduzir a gravidade de eventuais lesões na execução. Um operador médico melhora o efeito do kit.</p>
    <details class="card-details"><summary>Ver detalhes do relatório</summary>
     <p>Fonte · {{data.operational.report.funding==='contact'?'rede de contatos da sede':'consulta operacional avulsa'}}. Coleta em {{formatCampaignTurn(game,data.operational.report.collectedTurn,true)}}. Oferta de referência · {{formatCampaignTurn(game,data.operational.report.offerRevision)}}.</p>
    </details>
   </template>
   <p v-if="activeAnalysis('operational')" role="status">Relatório previsto para {{formatCampaignTurn(game,activeAnalysis('operational').dueTurn)}}{{activeAnalysis('operational').status==='scheduled'?' após confirmar o avanço.':'.'}}</p>
   <template v-else-if="data.operational.available&&(!data.operational.report||data.operational.report.stale)">
    <p>O relatório avalia o risco de ferimentos e orienta a escolha de um kit médico. Entrega em 1 dia.</p>
    <div class="personnel-actions">
     <button v-if="data.operational.contacts.remaining>0" type="button" class="secondary" :disabled="locked"
      @click="scheduleAnalysis('operational','contact')">Agendar com contato · {{data.operational.contacts.remaining}} de {{data.operational.contacts.total}}</button>
     <button type="button" class="secondary" :disabled="locked||game.cashCents<data.operational.costCents"
      @click="scheduleAnalysis('operational','cash')">Agendar avulsa · {{money(data.operational.costCents)}}</button>
    </div>
   </template>
  </section>
  <div v-if="!operationalOnly" class="intel-topics"><article v-for="t in topics" :key="t.topic" data-action-card :id="'intelligence-'+targetId+'-'+t.topic" class="intel-topic"><div class="panel-heading"><strong>{{labels[t.topic]}} · {{levels[t.level]}}<CardNews :game-id="game.id" :news-key="newsScope+'.intelligence:'+t.topic" :label="labels[t.topic]" /></strong><span v-if="t.conflicting" class="tag">FONTES CONFLITANTES</span><span v-else-if="t.stale" class="tag">OBSOLETA</span></div><p>{{topicSummary(t)}}</p><details class="card-details"><summary>Ver detalhes da estimativa</summary><IntelligenceEstimate :label="labels[t.topic]" :estimate="t.estimate" :confidence="t.confidence" :inverse="['tension','difficulty','risk'].includes(t.topic)"><p class="indicator-help">{{indicatorHelp[t.topic]}}</p></IntelligenceEstimate></details>
 <details v-if="t.analysisReport" class="card-details">
  <summary>Análise de {{formatCampaignTurn(game,t.analysisReport.collectedTurn)}}</summary>
  <IntelligenceEstimate :label="'Resultado da análise de '+labels[t.topic].toLowerCase()" :estimate="t.analysisReport.estimate" :confidence="t.analysisReport.confidence" :inverse="['tension','difficulty','risk'].includes(t.topic)" />
 </details>
 <p v-if="t.activeAnalysis" role="status">{{t.activeAnalysis.status==='scheduled'?'Análise agendada':'Análise em andamento'}}<template v-if="t.activeAnalysis.dueTurn!=null"> · entrega prevista para {{formatCampaignTurn(game,t.activeAnalysis.dueTurn)}}</template>.</p>
 <button v-else type="button" class="secondary action-block" :disabled="locked||game.cashCents<data.analysis.costCents"
  @click="scheduleAnalysis(t.topic)">Agendar análise de {{labels[t.topic].toLowerCase()}} · {{money(data.analysis.costCents)}}</button>
 </article></div>

 <button v-if="!operationalOnly" class="secondary intel-history action-block" @click="expanded=!expanded">{{expanded?'Ocultar histórico':'Histórico de conhecimento'}}</button><FocusDialog v-if="expanded" title="Histórico de conhecimento" :busy="busy" :error="error" @close="expanded=false"><div class="intel-history-content"><article v-for="r in history" :key="r.id" class="mission-report"><span class="eyebrow">{{labels[r.topic]}} · {{r.sourceName}}</span><EstimateBar :label="labels[r.topic]+' · registro histórico'" :min="r.estimate.min" :max="r.estimate.max" :inverse="['tension','difficulty','risk'].includes(r.topic)" /><p>{{levels[r.collectedLevel]}} na coleta<br>Coletada em {{formatCampaignTurn(game,r.collectedTurn,true)}} · válida até {{formatCampaignTurn(game,r.validUntilTurn)}} · confiança atual {{r.confidence}}%<span v-if="r.stale"> · obsoleta</span><br><span v-if="r.supersedesId">Atualiza registro anterior desta fonte.</span></p></article><button v-if="data.pagination.hasMore" class="secondary action-block" @click="more">Carregar mais registros</button></div></FocusDialog>
 </template><p v-else>Carregando conhecimento…</p></section></template>

<style scoped>

.intel-panel.intel-integrated{padding:0;border:0;border-radius:0;background:transparent;margin:24px 0}
.intel-guide{margin:16px 0}.intel-guide summary{cursor:pointer;min-height:44px;font-size:var(--text-body)}.intel-guide p{font-size:var(--text-body);margin-bottom:12px}
.intel-integrated .intel-topics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:24px 0}.intel-integrated .intel-topic{min-width:0;padding:16px;border:1px solid #30363c;background:#161a1e}.intel-integrated .intel-topic>.panel-heading{padding-bottom:12px;margin-bottom:16px;flex-wrap:wrap}.intel-integrated .intel-topic p{font-size:var(--text-caption)}@media(max-width:600px){.intel-integrated .intel-topics{grid-template-columns:1fr}}
.indicator-help{font-size:var(--text-body);margin:14px 0}.intel-topic>details{margin:16px 0}.intel-topic>button,.intel-retry>button,.intel-panel>.intel-history,.intel-history-content>button{display:block;width:100%;margin-top:var(--space-4);text-align:center;white-space:normal}

.intel-panel,.intel-panel.intel-integrated{margin:var(--space-4) 0;padding:var(--space-4)}
.intel-panel.intel-integrated{padding:0}
.intel-topic{padding:var(--space-4) 0}
.intel-topic p,.intel-integrated .intel-topic p,.intel-guide p{font-size:var(--text-body);line-height:1.5;margin:var(--space-3) 0}

.intel-guide>summary{font-size:var(--text-body);line-height:1.5;font-weight:600;min-height:44px;padding:var(--space-3) 0;cursor:pointer}
.intel-guide{margin:var(--space-3) 0}

.intel-integrated .intel-topics{gap:var(--space-4);margin:var(--space-4) 0}
</style>
