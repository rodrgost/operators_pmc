<script setup lang="ts">
const props=withDefaults(defineProps<{title:string;busy?:boolean;error?:string}>(),{busy:false,error:''})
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
 <dialog ref="dialog" class="modal-surface focus-dialog" :aria-label="title" @cancel="requestClose">
  <header class="focus-dialog-heading"><h2>{{title}}</h2><button type="button" class="secondary" :disabled="busy" :aria-label="'Fechar '+title" autofocus @click="requestClose()">Fechar ✕</button></header>
  <div class="focus-dialog-content"><p v-if="error" class="error" role="alert">{{error}}</p><slot /></div>
  <footer v-if="$slots.footer" class="focus-dialog-footer"><slot name="footer" /></footer>
 </dialog>
</template>
<style>
dialog.focus-dialog[open]{display:flex;flex-direction:column}
.focus-dialog-heading,.focus-dialog-footer{flex-shrink:0}
.focus-dialog-heading{
 display:flex;
 align-items:center;
 justify-content:space-between;
 gap:var(--space-3);
 height:auto;
 min-height:0;
 color:inherit;
 padding:var(--space-4) var(--space-6);
 border-bottom:1px solid var(--command-line);
}
.focus-dialog-heading h2{margin:0;font-size:var(--text-section);line-height:1.3;overflow-wrap:anywhere}
.focus-dialog-heading button{flex-shrink:0;min-height:44px}
.focus-dialog-content{
 min-height:0;
 min-width:0;
 padding:var(--space-6);
 overflow:auto;
 overscroll-behavior:contain;
 font-size:var(--text-body);
 line-height:1.5;
}
.focus-dialog-content .inline-action{margin:0;border:0;padding:0}
.focus-dialog-content .candidate-comparison{overflow-x:auto}
.focus-dialog-content .inline-action>.personnel-actions{position:static;bottom:auto;background:transparent;padding:0;margin-top:var(--space-4)}
.focus-dialog-content .inline-action>h2{font-size:var(--text-section);margin:0 0 var(--space-4)}
.focus-dialog-content .inline-action>h3{font-size:var(--text-subtitle);margin:0 0 var(--space-3)}
.focus-dialog-content .inline-action>p{margin:var(--space-3) 0}
.focus-dialog-content .inline-action>button:first-child{display:none}
.focus-dialog-content .intel-panel{margin:0}
.focus-dialog-footer{display:block;margin:0;padding:var(--space-3) var(--space-6);border-top:1px solid var(--command-line)}
@media(max-width:640px){
 .focus-dialog-heading,.focus-dialog-content{padding:var(--space-4)}
 .focus-dialog-footer{padding:var(--space-2) var(--space-4)}
}
</style>
