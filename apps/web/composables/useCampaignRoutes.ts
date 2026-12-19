import type {Ref} from 'vue'

// Hash routes also work in the offline/static distribution without server rewrites.
export function useCampaignRoutes(options:{game:Ref<any>;tab:Ref<string>;sections:Ref<Record<string,string>>;financeSection:Ref<string>;financeOpen:Ref<boolean>;scrollContainer:Ref<HTMLElement|null>;select:(id:string)=>Promise<boolean>;home:()=>Promise<void>;isLocked?:()=>boolean}){
 const {game,tab,sections,financeSection,financeOpen,scrollContainer}=options
 const previousScrollRestoration=window.history.scrollRestoration
 window.history.scrollRestoration='manual'
 const paths:Record<string,string>={overview:'command',world:'world',contracts:'missions/contracts',operations:'missions/operations',operators:'company/operators',infrastructure:'company/logistics',finance:'company/finance'}
 let restoring=false,current='',sequence=0
 const positions=new Map<string,number>()
 const defaults:Record<string,string>={operators:'roster',infrastructure:'headquarters',world:'regions',operations:'missions',finance:'summary'}
 const routeTab=()=>financeOpen.value?'finance':tab.value
 const isFinance=(route:string)=>route.includes('/company/finance/')
 const key=()=>{
  const destination=routeTab()
  const section=destination==='finance'?financeSection.value:sections.value[destination]||defaults[destination]
  return game.value?'#/campaign/'+encodeURIComponent(game.value.id)+'/'+paths[destination]+(section?'/'+section:''):''
 }
 function remember(){if(current&&!isFinance(current)&&scrollContainer.value)positions.set(current,scrollContainer.value.scrollTop)}
 function restorePosition(){scrollContainer.value?.scrollTo({top:positions.get(current)||0,behavior:'instant'})}
 async function move(){
  if(restoring)return
  const next=key();if(next===current)return
  const wasFinance=isFinance(current), opensFinance=isFinance(next)
  remember();current=next
  const url=window.location.pathname+window.location.search+next
  if(wasFinance){
   window.history.replaceState(opensFinance?window.history.state:null,'',url)
  }else{
   window.history.pushState(opensFinance?{operatorsFinance:true}:null,'',url)
  }
  const ticket=++sequence
  await nextTick();if(ticket===sequence&&!opensFinance&&!wasFinance)restorePosition()
 }
 async function restore(){
  if(options.isLocked?.()){window.history.replaceState(null,'',window.location.pathname+window.location.search+current);return}
  const match=window.location.hash.match(/^#\/campaign\/([^/]+)\/(command|world|missions\/(?:contracts|operations)|company\/(?:operators|logistics|finance))(?:\/([a-z]+))?$/)
  if(window.location.hash&&!match)return
  remember();restoring=true;++sequence
  try{
   if(!match){financeOpen.value=false;if(game.value)await options.home();current='';return}
   const id=decodeURIComponent(match[1]),destination=Object.keys(paths).find(k=>paths[k]===match[2])!
   const sameGame=game.value?.id===id
   if(!sameGame&&!await options.select(id))return
   const requestedSection=destination==='world'&&['news','intelligence'].includes(match[3])?'regions':destination==='operations'&&match[3]==='decisions'?'missions':destination==='operators'&&!['roster','recruitment'].includes(match[3]??'')?'roster':match[3]
   sections.value={...sections.value,[destination]:requestedSection||defaults[destination]||''}
   if(destination==='finance')financeSection.value=sections.value.finance==='ledger'?'ledger':'summary'
   financeOpen.value=destination==='finance'
   if(destination!=='finance'||!sameGame)tab.value=destination==='finance'?'overview':destination
   current=key()
   await nextTick()
   if(!financeOpen.value)restorePosition()
  }finally{restoring=false}
 }
 watch([()=>game.value?.id,routeTab,()=>financeOpen.value?financeSection.value:sections.value[tab.value]],move,{flush:'pre'})
 window.addEventListener('popstate',restore)
 onBeforeUnmount(()=>{window.removeEventListener('popstate',restore);window.history.scrollRestoration=previousScrollRestoration})
 return restore
}
