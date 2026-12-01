<script setup lang="ts">
const props=defineProps<{gameId:string;newsKey:string;label:string}>()
const news=useNavigationNews()
const button=ref<HTMLButtonElement|null>(null)
const unread=computed(()=>news.unreadCursor(props.gameId,props.newsKey))
function markRead(){news.markRead(props.gameId,props.newsKey)}

watch([button,unread],([element,cursor],_,onCleanup)=>{
 if(!element||!cursor||typeof IntersectionObserver==='undefined')return
 let timer:number|undefined
 const cancel=()=>window.clearTimeout(timer)
 const observer=new IntersectionObserver(([entry])=>{
  cancel()
  if(!entry||entry.intersectionRatio<0.75||document.hidden)return
  timer=window.setTimeout(()=>{
   if(document.hidden||unread.value!==cursor)return
   const {left,top,width,height}=element.getBoundingClientRect()
   // Sticky controls and modal dialogs can cover an intersecting card.
   if(element.contains(document.elementFromPoint(left+width/2,top+height/2)))markRead()
  },1000)
 },{threshold:0.75})
 const resume=()=>{
  cancel()
  observer.unobserve(element)
  if(!document.hidden)observer.observe(element)
 }
 observer.observe(element)
 document.addEventListener('visibilitychange',resume)
 onCleanup(()=>{
  cancel()
  observer.disconnect()
  document.removeEventListener('visibilitychange',resume)
 })
},{flush:'post'})
</script>

<template>
 <button v-if="unread" ref="button" type="button" class="card-news" :aria-label="'Marcar como visto: '+label" title="Marcar como visto" @click.stop="markRead">
  <NavigationBadge status="new" />
 </button>
</template>

<style scoped>
.card-news{display:inline-flex;align-items:center;justify-content:center;width:24px;min-width:24px;height:24px;min-height:24px;padding:0;background:transparent;border:0;vertical-align:middle}
.card-news :deep(.navigation-badge){margin:0}
</style>
