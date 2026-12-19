<script setup lang="ts">
import { ref, watch } from 'vue'
import GameIcon from './GameIcon.vue'

const props = withDefaults(defineProps<{
  src?: string
  alt?: string
  icon?: string
  variant?: 'facility' | 'kit' | 'vehicle'
  grayscale?: boolean
  locked?: boolean
  eager?: boolean
}>(), { alt: '', icon: 'kit', variant: 'facility', grayscale: false, locked: false, eager: false })
const failed = ref(false)
watch(() => props.src, () => { failed.value = false })
</script>

<template>
  <span class="hq-artwork" :class="['artwork-'+variant, { grayscale: grayscale || locked }]">
    <img v-if="src && !failed" :key="src" :src="src" :alt="alt" :loading="eager?'eager':'lazy'" decoding="async" @error="failed=true">
    <span v-else class="hq-artwork-fallback" :role="alt?'img':undefined" :aria-label="alt||undefined" :aria-hidden="alt?undefined:true">
      <GameIcon :name="icon" />
    </span>
    <span v-if="locked" class="hq-artwork-lock" aria-hidden="true" />
  </span>
</template>

<style scoped>
.hq-artwork{position:relative;display:block;width:100%;aspect-ratio:16/9;min-width:0;overflow:hidden;background:var(--command-raised)}
.hq-artwork.artwork-kit{aspect-ratio:1}
.hq-artwork.artwork-vehicle{aspect-ratio:4/3}
.hq-artwork>img,.hq-artwork-fallback{display:block;width:100%;height:100%;object-fit:cover}
.hq-artwork.artwork-vehicle>img{object-fit:contain}
.hq-artwork.grayscale>img,.hq-artwork.grayscale .hq-artwork-fallback{filter:grayscale(1);opacity:.65}
.hq-artwork-fallback{display:grid;place-items:center;color:var(--color-text-muted);background:linear-gradient(145deg,var(--command-raised),var(--command-surface))}
.hq-artwork-fallback :deep(.game-icon){width:32%;height:48%;max-width:64px}
.hq-artwork-lock{position:absolute;top:var(--space-2);right:var(--space-2);width:14px;height:11px;margin-top:5px;background:var(--color-text);border-radius:2px}
.hq-artwork-lock::before{content:"";position:absolute;width:8px;height:7px;left:3px;top:-6px;border:2px solid var(--color-text);border-bottom:0;border-radius:5px 5px 0 0;box-sizing:border-box}
</style>
