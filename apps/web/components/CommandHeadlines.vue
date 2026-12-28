<script setup lang="ts">
import type {Headline} from '../../../packages/domain/headlines'
defineProps<{headlines:Headline[];dateAt:(turn:number)=>string;disabled?:boolean}>()
const emit=defineEmits<{open:[headline:Headline]}>()
const icons:Record<Headline['kind'],string>={conflict_started:'kit-combat',conflict_ended:'mission-security',control_changed:'headquarters',treatment_finished:'kit-medical',rival_claimed:'clipboard'}
</script>
<template>
 <section class="command-headlines" aria-label="O que mudou no último avanço">
  <button v-for="headline in headlines" :key="headline.id" type="button" class="command-headline" :class="'command-headline--'+headline.kind" :disabled="disabled" @click="emit('open',headline)">
   <GameIcon :name="icons[headline.kind]" /><span>{{headline.title}}</span><small>{{dateAt(headline.turn)}}</small>
  </button>
 </section>
</template>
<style scoped>
.command-headlines{border-bottom:1px solid var(--command-line);background:var(--command-surface)}
.command-headline{display:grid;grid-template-columns:20px minmax(0,1fr) auto;align-items:center;gap:var(--space-2);width:100%;min-height:var(--control-touch-size);margin:0;padding:var(--space-1) var(--command-content-inset,var(--space-4));border:0;border-radius:0;background:transparent;color:var(--color-text);font:inherit;font-size:var(--text-body);line-height:1.3;text-align:left;white-space:normal;cursor:pointer}
.command-headline+.command-headline{border-top:1px solid var(--command-line)}
.command-headline span{min-width:0;overflow-wrap:anywhere}
.command-headline small{font-size:var(--text-caption);color:var(--color-text-muted)}
.command-headline .game-icon{width:20px;height:20px;color:var(--command-accent)}
.command-headline--conflict_started .game-icon{color:var(--command-danger)}
.command-headline:focus-visible{outline:2px solid var(--command-info);outline-offset:-2px}
.command-headline:disabled{opacity:.5;cursor:default}
</style>
