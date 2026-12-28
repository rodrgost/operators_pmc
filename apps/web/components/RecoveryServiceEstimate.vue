<script setup lang="ts">
import {formatCampaignDuration} from '../utils/campaignTime'
defineProps<{
 estimate:{days:number;readyInDays:number|null;remainingCostCents:number;nextDayCostCents:number;prepaid:boolean;legacy:boolean;blocked:'arrears'|'cash'|null}
 active:boolean
 money:(cents:number)=>string
}>()
</script>
<template>
 <div class="recovery-estimate">
  <dl>
   <div><dt>{{active?'Trabalho restante':'Prazo após iniciar'}}</dt><dd>{{formatCampaignDuration(estimate.days)}}</dd></div>
   <div v-if="estimate.readyInDays!=null&&estimate.readyInDays>0"><dt>Apto após</dt><dd>{{formatCampaignDuration(estimate.readyInDays)}} de serviço</dd></div>
   <div><dt>{{active?'Custo restante':'Custo estimado'}}</dt><dd>{{estimate.prepaid?'Já pago':money(estimate.remainingCostCents)}}</dd></div>
   <div v-if="!estimate.prepaid&&estimate.days>0"><dt>Próximo dia de serviço</dt><dd>{{money(estimate.nextDayCostCents)}}</dd></div>
  </dl>
  <p v-if="estimate.blocked" class="recovery-blocked" role="status">{{estimate.blocked==='arrears'?'Aguardando quitação da sede':'Caixa insuficiente para o próximo dia de serviço'}}</p>
  <p v-if="estimate.legacy">Serviço anterior ao balanceamento.</p>
  <p v-if="!active">Não inclui espera por vaga ou caixa.</p>
 </div>
</template>
<style scoped>
.recovery-estimate{display:grid;gap:var(--space-1);min-width:0}
.recovery-estimate dl{display:grid;gap:var(--space-1);margin:0}
.recovery-estimate dl>div{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:var(--space-1) var(--space-2)}
.recovery-estimate dt,.recovery-estimate p{font-size:var(--text-caption);color:var(--color-text-muted);margin:0}
.recovery-estimate dd{font-size:var(--text-caption);font-variant-numeric:tabular-nums;color:var(--color-text);margin:0;font-weight:600}
.recovery-estimate .recovery-blocked{color:var(--command-warning)}
</style>
