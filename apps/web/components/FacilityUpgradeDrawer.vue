<script setup lang="ts">
import { useId } from 'vue'

withDefaults(defineProps<{
  title: string
  open?: boolean
  status?: string
  disabled?: boolean
}>(), { open: false, disabled: false })
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const contentId = useId()
</script>

<template>
  <section class="hq-upgrade-drawer">
    <button type="button" class="hq-upgrade-toggle" :aria-expanded="open" :aria-controls="contentId" :disabled="disabled" @click="emit('update:open', !open)">
      <span>{{ title }}</span><span class="hq-upgrade-chevron" aria-hidden="true">{{ open?'−':'+' }}</span>
    </button>
    <p v-if="status" class="hq-upgrade-status" role="status">{{ status }}</p>
    <div v-show="open" :id="contentId" class="hq-upgrade-content">
      <slot />
      <div v-if="$slots.actions" class="hq-upgrade-actions"><slot name="actions" /></div>
    </div>
  </section>
</template>

<style scoped>
.hq-upgrade-drawer{min-width:0;border-block-start:1px solid var(--command-line);background:var(--command-surface)}
.hq-upgrade-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);min-height:var(--control-touch-size);padding:var(--space-3);text-align:left;border:0;background:transparent;color:var(--color-text);font:inherit;font-weight:var(--weight-emphasis);white-space:normal;cursor:pointer}
.hq-upgrade-toggle:focus-visible{outline:var(--focus-ring-width) solid var(--focus-ring-color);outline-offset:-2px}
.hq-upgrade-toggle:disabled{opacity:.6;cursor:not-allowed}
.hq-upgrade-chevron{color:var(--command-accent);font-size:var(--text-value)}
.hq-upgrade-status{margin:0;padding:0 var(--space-3) var(--space-3);color:var(--command-warning);font-size:var(--text-caption)}
.hq-upgrade-content,.hq-upgrade-actions{display:grid;gap:var(--space-3);min-width:0}
.hq-upgrade-content{padding:var(--space-3);border-top:1px solid var(--command-line)}
</style>
