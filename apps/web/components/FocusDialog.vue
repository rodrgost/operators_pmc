<script setup lang="ts">
const props=withDefaults(defineProps<{title:string;busy?:boolean;error?:string;fullscreen?:boolean}>(),{busy:false,error:''})
const emit=defineEmits(['close'])
const dialog=ref<HTMLDialogElement|null>(null)
let observer:MutationObserver|undefined
let previousFocus:HTMLElement|null=null
let previousCard:HTMLElement|null=null
function requestClose(event?:Event){event?.preventDefault();if(!props.busy)emit('close')}
onMounted(()=>{
 previousFocus=document.activeElement as HTMLElement|null
 previousCard=previousFocus?.closest<HTMLElement>('[data-action-card]')??null
 const el=dialog.value!
 const ancestors:HTMLElement[]=[]
 for(let parent=el.parentElement;parent;parent=parent.parentElement)ancestors.push(parent)
 function syncVisibility(){
  const visible=ancestors.every(parent=>!parent.hidden&&getComputedStyle(parent).display!=='none')
  if(visible&&!el.open)el.showModal()
  else if(!visible&&el.open)el.close()
 }
 observer=new MutationObserver(syncVisibility)
 for(const parent of ancestors)observer.observe(parent,{attributes:true,attributeFilter:['style','hidden']})
 syncVisibility()
})
onBeforeUnmount(()=>{
 observer?.disconnect()
 dialog.value?.close()
 const focusAfterClose=document.activeElement
 nextTick(()=>{
  if(document.querySelector('dialog[open]')||(document.activeElement!==focusAfterClose&&document.activeElement!==document.body))return
  if(previousFocus?.isConnected&&!previousFocus.matches(':disabled')&&previousFocus.getClientRects().length){
   previousFocus.focus({preventScroll:true})
  }else if(previousCard?.isConnected&&previousCard.getClientRects().length){
   if(!previousCard.hasAttribute('tabindex'))previousCard.tabIndex=-1
   previousCard.focus({preventScroll:true})
  }
 })
})
</script>
<template>
 <dialog ref="dialog" class="focus-dialog" :class="{'focus-dialog-fullscreen':fullscreen}" :aria-label="title" @cancel="requestClose">
  <header class="focus-dialog-heading"><button v-if="fullscreen" type="button" class="secondary" :disabled="busy" autofocus @click="requestClose()">← {{title}}</button><h2 v-else>{{title}}</h2><button v-if="!fullscreen" type="button" class="secondary" :disabled="busy" :aria-label="'Fechar '+title" autofocus @click="requestClose()">Fechar ✕</button></header>
  <div class="focus-dialog-content"><p v-if="error" class="error" role="alert">{{error}}</p><slot /></div>
  <footer v-if="$slots.footer" class="focus-dialog-footer"><slot name="footer" /></footer>
 </dialog>
</template>
<style>
dialog.focus-dialog{
 --dialog-inline-gap:24px;
 position:fixed;
 inset:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);
 margin:auto;
 box-sizing:border-box;
 width:min(var(--focus-dialog-max-width,960px),calc(100% - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px) - 2 * var(--dialog-inline-gap)));
 max-width:none;
 height:fit-content;
 max-height:calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 48px);
 padding:0;
 overflow:hidden;
 border:1px solid var(--command-line);
 border-radius:var(--radius-panel);
 background:var(--command-surface);
 color:var(--color-text);
 box-shadow:var(--shadow-dialog);
}
dialog.focus-dialog[open]{display:flex;flex-direction:column}
dialog.focus-dialog::backdrop{background:rgb(0 0 0 / 60%)}
.focus-dialog-heading{display:flex;align-items:center;justify-content:space-between;gap:var(--space-4);background:var(--command-surface);border-bottom:1px solid var(--command-line)}
.focus-dialog-heading h2{min-width:0;margin:0;font-size:var(--text-section);overflow-wrap:anywhere}
.focus-dialog-heading button{flex-shrink:0;min-height:var(--control-compact-size);max-width:100%;white-space:normal;overflow-wrap:anywhere}
.focus-dialog-content{flex:1 1 auto;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;overflow-wrap:anywhere}
.focus-dialog-fullscreen>.focus-dialog-content{padding:0}
.focus-dialog-fullscreen>.focus-dialog-footer{background:var(--command-surface)}
.focus-dialog-fullscreen>.focus-dialog-heading{padding:0 var(--space-3);background:var(--command-surface)}
.focus-dialog-fullscreen>.focus-dialog-heading button{border:0;background:transparent}
@media(max-width:759px){
 dialog.focus-dialog-fullscreen{width:auto;height:auto;max-height:none;margin:0;border:0}
}
.focus-dialog-content .inline-action{margin:0;border:0;padding:0}
.focus-dialog-content .candidate-comparison{overflow-x:auto}
@media(max-width:999px){
 dialog.focus-dialog{--dialog-inline-gap:16px}
}
@media(max-width:640px){
 dialog.focus-dialog{--dialog-inline-gap:12px}
}

.focus-dialog-heading{height:auto;min-height:0;color:inherit;padding:var(--space-4) var(--space-6)}
.focus-dialog-heading h2{font-size:var(--text-section);line-height:var(--line-heading)}
.focus-dialog-content{padding:var(--space-6);font-size:var(--text-body);line-height:var(--line-body)}
.focus-dialog-content .inline-action>.personnel-actions{position:static;bottom:auto;background:transparent;padding:0;margin-top:var(--space-4)}
.focus-dialog-content .inline-action>h2{font-size:var(--text-section);margin:0 0 var(--space-4)}
.focus-dialog-content .inline-action>h3{font-size:var(--text-subtitle);margin:0 0 var(--space-3)}
.focus-dialog-content .inline-action>p{margin:var(--space-3) 0}
.focus-dialog-content .inline-action>button:first-child{display:none}
.focus-dialog-content .intel-panel{margin:0}
@media(max-width:640px){.focus-dialog-heading,.focus-dialog-content{padding:var(--space-4)}}
.focus-dialog-heading,.focus-dialog-footer{flex-shrink:0}
.focus-dialog-footer{display:block;margin:0;padding:var(--space-3) var(--space-6);border-top:1px solid var(--command-line);background:var(--command-surface)}
@media(max-width:640px){.focus-dialog-footer{padding:var(--space-2) var(--space-4)}}
@media(max-width:999px) and (max-height:420px){
 dialog.focus-dialog{max-height:calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 12px)}
 dialog.focus-dialog-fullscreen{width:auto;height:auto;max-height:none;margin:0;border:0}
 .focus-dialog-heading,.focus-dialog-footer{padding:var(--space-1) var(--space-3)}
 .focus-dialog-content{padding:var(--space-3)}
}
@media(max-width:360px){
 .focus-dialog-heading{gap:var(--space-2);padding:var(--space-2) var(--space-3)}
 .focus-dialog-content{padding:var(--space-3)}
 .focus-dialog-footer{padding-inline:var(--space-3)}
}

</style>
