<script setup lang="ts">
const details=ref<HTMLDetailsElement|null>(null)
let closeTimer:ReturnType<typeof setTimeout>|undefined
function clearTimer(){clearTimeout(closeTimer);closeTimer=undefined}
function close(){clearTimer();if(details.value)details.value.open=false}
function resetTimer(){
 clearTimer()
 if(details.value?.open)closeTimer=setTimeout(close,8000)
}
function outside(event:PointerEvent){
 if(event.target instanceof Node&&!details.value?.contains(event.target))close()
}
function escape(event:KeyboardEvent){
 if(event.key==='Escape'&&details.value?.open){
  close()
  details.value.querySelector('summary')?.focus()
 }
}
onMounted(()=>{
 document.addEventListener('pointerdown',outside)
 document.addEventListener('keydown',escape)
})
onBeforeUnmount(()=>{
 clearTimer()
 document.removeEventListener('pointerdown',outside)
 document.removeEventListener('keydown',escape)
})
</script>
<template>
 <details ref="details" class="company-details" @toggle="resetTimer" @pointerdown="resetTimer" @keydown="resetTimer" @scroll.capture="resetTimer">
  <slot />
 </details>
</template>
