<script setup lang="ts">
import { rules } from '../../../packages/rules'
import { campaignDateTime, campaignTimeAt } from '../../../packages/rules/campaign-time'
import { bankHistory, bankLedgerNewest, bankSchedule, bankSpending, type BankForecast, type BankLedgerEntry } from '../utils/companyBank'

const props = defineProps<{
 game: { name: string; currentTurn: number; cashCents: number; reputation: number; status: string; date: string; dailyFromTurn?: number }
 command: {
  advanceForecasts?: BankForecast[]
  finance?: { monthlyTotalCents: number; runwayMonths: number | null; totalArrearsCents: number }
  planningError?: string | null
 } | null
 operations: { contracts?: { id: string; title: string; rewardCents: number }[]; missions?: { id: string; contractId: string; status: string; advanceCents: number }[] }
 ledger: BankLedgerEntry[]
 alerts: { id: string; title: string; description: string }[]
 entryName: (type: string) => string
}>()
const section = defineModel<string>('section', { required: true })
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const body = ref<HTMLElement>()
const period = ref<'past' | 'future'>('past')
const forecast = computed(() => props.command?.advanceForecasts ?? [])
const schedule = computed(() => bankSchedule(forecast.value, props.game.cashCents))
const last = computed(() => forecast.value.at(-1))
const shortfall = computed(() => forecast.value.find(point => point.cashAfterObligationsCents < 0))
const receivables = computed(() => {
 const contracts = new Map((props.operations.contracts ?? []).map(contract => [contract.id, contract]))
 return (props.operations.missions ?? []).flatMap(mission => {
  if (mission.status !== 'active' && mission.status !== 'awaiting_decision') return []
  const contract = contracts.get(mission.contractId)
  if (!contract || contract.rewardCents <= mission.advanceCents) return []
  return [{ id:mission.id, title:contract.title, maximum:contract.rewardCents - mission.advanceCents }]
 })
})
const recentBills = computed(() => schedule.value.entries.filter(entry => entry.amount < 0))
const nextBill = computed(() => recentBills.value.find(entry => entry.title === 'Salários') ?? recentBills.value[0])
const ledgerNewest = computed(() => bankLedgerNewest(props.ledger))
const ledgerSpending = computed(() => bankSpending(props.ledger))
const spending = computed(() => period.value === 'past' ? ledgerSpending.value : schedule.value.spending)
const total = computed(() => spending.value.reduce((sum, category) => sum + category.amount, 0))
const formatter = new Intl.NumberFormat('pt-BR', { style:'currency', currency:'USD' })
const money = (cents: number) => formatter.format(cents / 100)
const signed = (cents: number) => (cents > 0 ? '+' : '') + money(cents)
const chartDate = new Intl.DateTimeFormat('pt-BR', { day:'2-digit', month:'2-digit', timeZone:'UTC' })
const timeAt = (turn: number) => campaignTimeAt(props.game.date, props.game.currentTurn, turn, props.game.dailyFromTurn)
const chartDateAt = (turn: number) => chartDate.format(timeAt(turn))
const chart = computed(() => {
 const past = bankHistory(props.ledger, props.game.currentTurn, props.game.cashCents)
 const future = [past.at(-1)!, ...forecast.value.map(point => ({ turn:point.throughTurn, balance:point.cashAfterObligationsCents }))]
 const start = past[0].turn
 const startTime = timeAt(start).getTime()
 const span = Math.max(1, timeAt(future.at(-1)!.turn).getTime() - startTime)
 const values = [...past, ...future].map(point => point.balance)
 const low = Math.min(0, ...values)
 const high = Math.max(100, ...values)
 const x = (turn: number) => 44 + (timeAt(turn).getTime() - startTime) * 272 / span
 const y = (balance: number) => 14 + (high - balance) * 78 / (high - low)
 const trace = (points: typeof past) => points.map(point => `${x(point.turn)},${y(point.balance)}`).join(' ')
 const short = new Intl.NumberFormat('pt-BR', { notation:'compact', maximumFractionDigits:1 })
 const ticks = [...new Set([high, 0, low])].filter(value => value !== 0 || (high - low > 0 && (y(0) - y(high) >= 14) && (low === 0 || y(low) - y(0) >= 14)))
 return {
  past:trace(past), future:trace(future), ticks:ticks.map(balance => ({ y:y(balance), label:short.format(balance / 100) })),
  zero:y(0), currentX:x(props.game.currentTurn), currentY:y(props.game.cashCents), start,
 }
})
function showDue(){
 section.value = 'ledger'
 period.value = 'future'
 nextTick(() => dialog.value?.querySelector<HTMLElement>('#vertice-next-payment')?.focus({ preventScroll:false }))
}
watch(section, () => { if(body.value)body.value.scrollTop = 0 })
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
 <dialog ref="dialog" class="vertice-bank" aria-labelledby="vertice-name" @cancel.prevent="emit('close')">
  <header class="bank-header">
   <span class="bank-mark" aria-hidden="true">V</span>
   <div><h2 id="vertice-name">Banco Vértice</h2><p>Conta empresarial · {{game.name}}</p></div>
   <button type="button" class="bank-close" aria-label="Fechar banco" autofocus @click="emit('close')">×</button>
  </header>
  <div class="bank-balance">
   <span>Saldo disponível</span>
   <strong>{{money(game.cashCents)}}</strong>
   <span>{{formatCampaignTurn(game,game.currentTurn)}}</span>
  </div>
  <nav class="bank-tabs" aria-label="Conta empresarial">
   <button type="button" :aria-pressed="section!=='ledger'" aria-controls="vertice-summary" @click="section='summary'">Resumo</button>
   <button type="button" :aria-pressed="section==='ledger'" aria-controls="vertice-statement" @click="section='ledger'">Extrato</button>
  </nav>
  <div ref="body" class="bank-body">
   <section v-show="section!=='ledger'" id="vertice-summary" aria-label="Resumo financeiro">
    <button v-if="nextBill" type="button" class="bank-due" @click="showDue">
     <span><strong>{{nextBill.title==='Salários'?'Próxima folha':nextBill.title}}</strong><small>{{formatCampaignTurn(game,nextBill.turn)}}</small></span>
     <strong>{{money(-nextBill.amount)}}</strong><span aria-hidden="true">›</span>
    </button>
    <div class="bank-heading"><h3>Evolução do caixa</h3><small>USD</small></div>
    <svg class="bank-plot" viewBox="0 0 330 120" role="img" aria-labelledby="vertice-chart-title">
     <title id="vertice-chart-title">Saldo disponível de {{money(game.cashCents)}} em {{formatCampaignTurn(game,game.currentTurn)}}<template v-if="last">. Previsão de {{money(last.cashAfterObligationsCents)}} em {{formatCampaignTurn(game,last.throughTurn)}}</template>.</title>
     <line x1="44" x2="316" :y1="chart.zero" :y2="chart.zero" class="chart-zero"/>
     <g v-for="tick in chart.ticks" :key="tick.y">
      <line x1="44" x2="316" :y1="tick.y" :y2="tick.y" class="chart-grid"/>
      <text x="38" :y="tick.y+4" text-anchor="end">{{tick.label}}</text>
     </g>
     <line :x1="chart.currentX" :x2="chart.currentX" y1="10" y2="96" class="chart-grid"/>
     <polyline :points="chart.past"/>
     <polyline v-if="last" :points="chart.future" class="forecast-line"/>
     <circle :cx="chart.currentX" :cy="chart.currentY" r="4"/>
     <text v-if="chart.currentX>101" x="44" y="113">{{chartDateAt(chart.start)}}</text>
     <text v-if="last" :x="chart.currentX" y="113" :text-anchor="chart.currentX===44?'start':'middle'">Hoje</text>
     <text x="316" y="113" text-anchor="end">{{last?chartDateAt(last.throughTurn):'Hoje'}}</text>
    </svg>
    <div class="bank-legend"><span><i aria-hidden="true"/> Realizado</span><span v-if="last"><i class="forecast-key" aria-hidden="true"/> Previsão</span></div>
    <p v-if="shortfall" class="bank-warning">Faltam {{money(-shortfall.cashAfterObligationsCents)}} em {{formatCampaignTurn(game,shortfall.throughTurn)}}.</p>
    <p v-else-if="game.status==='financial_crisis'" class="bank-warning">Atenção financeira. Revise os compromissos da companhia.</p>
    <p v-if="last" class="bank-projection">Saldo previsto em {{formatCampaignTurn(game,last.throughTurn)}} <strong>{{money(last.cashAfterObligationsCents)}}</strong></p>
    <p v-else class="bank-note">{{command?.planningError || 'Previsão indisponível.'}}</p>
    <small v-if="last">Inclui dívidas, compromissos conhecidos e ordens pendentes. Receitas incertas de missões ficam fora da previsão.</small>
    <details v-if="command?.finance || alerts.length" class="bank-details">
     <summary>Detalhes financeiros</summary>
     <dl v-if="command?.finance">
      <div class="bank-row"><dt>Despesa mensal atual</dt><dd>{{money(command.finance.monthlyTotalCents)}}</dd></div>
      <div class="bank-row"><dt>Autonomia estimada</dt><dd>{{command.finance.runwayMonths===null?'Sem despesas mensais':command.finance.runwayMonths===0?'Menos de um mês':command.finance.runwayMonths+(command.finance.runwayMonths===1?' mês':' meses')}}</dd></div>
      <div v-if="command.finance.totalArrearsCents" class="bank-row"><dt>Em atraso</dt><dd>{{money(command.finance.totalArrearsCents)}}</dd></div>
      <div class="bank-row"><dt>Reputação</dt><dd>{{game.reputation}} / 100</dd></div>
     </dl>
     <p v-for="alert in alerts" :key="alert.id" class="bank-note"><strong>{{alert.title}}</strong> · {{alert.description}}</p>
    </details>
   </section>

   <section v-show="section==='ledger'" id="vertice-statement" aria-label="Extrato">
    <div class="bank-toggle" role="group" aria-label="Período do extrato">
     <button type="button" :aria-pressed="period==='past'" @click="period='past'">Histórico</button>
     <button type="button" :aria-pressed="period==='future'" @click="period='future'">Agendados</button>
    </div>
    <div aria-live="polite">
     <div class="bank-heading">
      <h3>{{period==='past'?'Despesas pagas':'Saídas previstas'}}</h3>
      <strong v-if="period==='past'||last">{{money(total)}}</strong>
     </div>
     <small>{{period==='past'?'Durante toda a campanha':'Próximos '+rules.maxBatch+' dias'}}</small>
     <div v-if="spending.length" class="bank-bar" aria-hidden="true">
      <span v-for="category in spending" :key="category.id" :style="{flexBasis:category.share+'%',background:category.color}"/>
     </div>
     <dl v-if="spending.length">
      <div v-for="category in spending" :key="category.id" class="bank-row">
       <dt><i class="bank-dot" :style="{background:category.color}" aria-hidden="true"/>{{category.title}}</dt>
       <dd>{{money(category.amount)}} <small class="bank-share">{{Math.round(category.share)}}%</small></dd>
      </div>
     </dl>
     <p v-else class="bank-note">{{period==='past'?'Nenhuma despesa registrada.':!last?'Previsão indisponível.':'Nenhuma saída prevista.'}}</p>
    </div>
    <h3 class="bank-entries-title">{{period==='past'?'Movimentações confirmadas':'Compromissos conhecidos'}}</h3>
    <dl v-if="period==='past'&&ledgerNewest.length">
     <div v-for="entry in ledgerNewest" :key="entry.sourceId+':'+entry.entryType" class="bank-row bank-entry">
      <dt>{{entry.description||entryName(entry.entryType)}}<small>{{campaignDateTime(new Date(entry.date),true)}}<template v-if="entry.detail"> · {{entry.detail}}</template></small></dt>
      <dd :class="{ 'bank-credit': entry.amountCents>0 }">{{signed(entry.amountCents)}}</dd>
     </div>
    </dl>
    <p v-else-if="period==='past'" class="bank-note">Nenhuma movimentação confirmada.</p>
    <dl v-else>
     <div v-for="entry in schedule.entries" :id="entry===nextBill?'vertice-next-payment':undefined" :key="entry.turn+':'+entry.title" :tabindex="entry===nextBill?-1:undefined" class="bank-row bank-entry">
      <dt>{{entry.title}}<small>{{formatCampaignTurn(game,entry.turn)}}</small></dt>
      <dd :class="{ 'bank-credit': entry.amount>0 }">{{signed(entry.amount)}}</dd>
     </div>
    </dl>
    <p v-if="period==='future'&&!schedule.entries.length" class="bank-note">Nenhum compromisso na previsão.</p>
    <template v-if="period==='future'&&receivables.length">
     <h3 class="bank-entries-title">Recebimentos condicionais</h3>
     <dl>
      <div v-for="receipt in receivables" :key="receipt.id" class="bank-row bank-entry">
       <dt>{{receipt.title}}<small>Depende do resultado da missão</small></dt>
       <dd>Até {{money(receipt.maximum)}}</dd>
      </div>
     </dl>
    </template>
   </section>
  </div>
 </dialog>
</template>

<style scoped>
.vertice-bank{
 --bank-ink:#251b32;--bank-muted:#625570;--bank-violet:#633c99;--bank-paper:#faf7ff;--bank-line:#e2d9ee;
 position:fixed;inset:0;box-sizing:border-box;margin:auto;padding:0;width:min(100% - 24px,460px);max-width:none;
 max-height:calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 40px);
 border:0;border-radius:24px;overflow:hidden;background:var(--bank-paper);color:var(--bank-ink);
 box-shadow:0 18px 60px #160c2b88;color-scheme:light;font-family:system-ui,sans-serif;font-size:14px;line-height:1.4;text-align:left
}
.vertice-bank[open]{display:flex;flex-direction:column;animation:bank-enter .23s ease-out}
.vertice-bank::backdrop{background:#1a122ba8;backdrop-filter:blur(5px)}
@keyframes bank-enter{from{opacity:.6;transform:translateY(22px)}to{opacity:1;transform:translateY(0)}}
@media(prefers-reduced-motion:reduce){.vertice-bank[open]{animation:none}}
@media(max-width:640px){
 .vertice-bank{inset:auto 0 max(6px,env(safe-area-inset-bottom,0px));width:calc(100% - 12px);margin:0 auto;max-height:calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 32px)}
}
.vertice-bank :is(h2,h3,p,dl,dd){margin:0}
.vertice-bank h3{font-size:15px}
.vertice-bank small,.bank-header p{font-size:12px;color:var(--bank-muted)}
.vertice-bank button{min-height:44px;min-width:0;margin:0;padding:0;border:0;background:none;color:inherit;text-transform:none;letter-spacing:normal;font:inherit;cursor:pointer}
.vertice-bank :is(button,summary):focus-visible{outline:2px solid var(--bank-violet);outline-offset:-2px}
.bank-header{display:flex;align-items:center;gap:9px;padding:10px 13px;background:var(--bank-paper);color:inherit;flex-shrink:0;min-height:0;height:auto}
.bank-header h2{font-size:18px;line-height:1.2}
.bank-header div{min-width:0;overflow-wrap:anywhere}
.bank-mark{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:10px;background:var(--bank-violet);color:white;font-size:19px;font-weight:800}
.vertice-bank .bank-close{margin-left:auto;width:44px;flex:none;border-radius:12px;background:#eee7f6;font-size:24px}
.bank-balance{position:relative;isolation:isolate;overflow:hidden;margin:0 12px;padding:13px 15px;flex-shrink:0;border-radius:16px;background:linear-gradient(120deg,#33234d,#513471);color:#fff}
.bank-balance::before,.bank-balance::after{content:'';position:absolute;z-index:-1;border:1px solid #c5a0f462;border-radius:50%;width:150px;height:150px;right:-35px;top:-23px}
.bank-balance::after{width:112px;height:112px;right:-16px;top:-4px}
.bank-balance span{font-size:12px;color:#eee2ff}
.bank-balance strong{display:block;margin:3px 0;font-size:clamp(24px,7vw,37px);line-height:1.15;letter-spacing:-.035em;overflow-wrap:anywhere}
.bank-tabs,.bank-toggle{display:flex;flex-shrink:0}
.bank-tabs{padding:2px 12px 0;border-bottom:1px solid var(--bank-line)}
.bank-tabs button,.bank-toggle button{flex:1;font-weight:650;color:var(--bank-muted)}
.bank-tabs button{border-bottom:2px solid transparent}
.bank-tabs button[aria-pressed=true]{color:var(--bank-violet);border-color:var(--bank-violet)}
.bank-body{padding:12px 14px;min-height:0;overflow:auto;overscroll-behavior:contain}
.vertice-bank .bank-due{display:flex;width:100%;align-items:center;text-align:left;gap:8px;margin-bottom:12px;padding:7px 9px;border-radius:10px;background:#eee6f8}
.bank-due span:first-child{flex:1}
.bank-due small,.bank-entry small{display:block}
.bank-heading,.bank-projection{display:flex;justify-content:space-between;align-items:baseline;gap:5px 10px;flex-wrap:wrap}
.bank-plot{display:block;width:100%;max-height:135px;margin-top:3px}
.bank-plot text{fill:var(--bank-muted);font-size:12px}
.bank-plot polyline{fill:none;stroke:var(--bank-violet);stroke-width:2.4;stroke-linejoin:round}
.bank-plot circle{fill:var(--bank-violet)}
.bank-plot .forecast-line{stroke-dasharray:5 4}
.chart-zero{stroke:#a89ab7}
.chart-grid{stroke:var(--bank-line)}
.bank-legend{display:flex;flex-wrap:wrap;gap:4px 13px;margin-bottom:6px;font-size:12px;color:var(--bank-muted)}
.bank-legend span{display:inline-flex;align-items:center;gap:5px}
.bank-legend i{width:13px;border-top:2px solid var(--bank-violet)}
.bank-legend .forecast-key{border-top-style:dashed}
.vertice-bank .bank-warning{padding:6px 0;color:#9e2d53;font-weight:650}
.bank-note{padding:5px 0;color:var(--bank-muted)}
.bank-toggle{gap:3px;padding:3px;border-radius:11px;background:#eee7f6;margin-bottom:10px}
.bank-toggle button{border-radius:8px}
.bank-toggle button[aria-pressed=true]{background:var(--bank-paper);color:var(--bank-violet)}
.bank-bar{display:flex;border-radius:6px;height:16px;overflow:hidden;margin:7px 0}
.bank-row{display:grid;align-items:baseline;grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:4px 0}
.bank-row dt{overflow-wrap:anywhere}
.bank-row dd,.bank-due>strong,.bank-balance strong{font-variant-numeric:tabular-nums}
.bank-row dd{font-weight:650;text-align:right}
.bank-entry{padding:8px 0;border-top:1px solid var(--bank-line)}
.bank-entry:focus{outline:2px solid var(--bank-violet);outline-offset:-2px;background:#eee7f6}
.vertice-bank .bank-entries-title{margin:12px 0 5px}
.bank-dot{display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:50%}
.bank-share{display:inline-block;min-width:31px;text-align:right;font-weight:400}
.bank-credit{color:#176148}
.bank-details{margin-top:7px;border-top:1px solid var(--bank-line)}
.bank-details summary{min-height:44px;padding:10px 0;font-weight:650;color:var(--bank-violet);cursor:pointer}
</style>
