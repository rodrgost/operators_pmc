import type { State, Summary, Event } from '../domain/index.ts';
import { countries, RULES_VERSION } from '../rules/index.ts';
import { campaignTimeAt, isMonthStart } from '../rules/campaign-time.ts';
// Shared pure rules; adapters provide SHA-256 through their platform APIs.
export const drawInput = (seed:string, turn:number, subsystem:string, entityId:string, key:string) => [seed,RULES_VERSION,turn,subsystem,entityId,key];
export const stateInput = (state:State) => [state.turn,state.cashCents,state.reputation,state.status];
export const drawFromHash = (hex:string) => parseInt(hex.slice(0,13),16)/0x10000000000000;
export function gameDate(startDate:string,turn:number,dailyFromTurn=0){return campaignTimeAt(startDate,0,turn,dailyFromTurn).toISOString()}
const closedMonth=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',month:'long',year:'numeric'});
export function resolveTurn(state:State,startDate:string,bulletinDraw:number,hash:string,dailyFromTurn=0):{state:State;summary:Summary}{
 const next={...state,turn:state.turn+1};const events:Event[]=[];
 const add=(type:string,title:string,description:string,important=false)=>events.push({turn:next.turn,sequence:events.length,type,title,description,important});
 add('turn_completed','Dia concluído','Um dia de campanha foi processado.');
 if(next.turn%4===0){const country=countries[Math.floor(bulletinDraw*countries.length)];add('public_bulletin',`Boletim · ${country.name}`,'Atualização pública registrada. A simulação de crises e contratos será incorporada nas próximas fases.');}
 if(isMonthStart({startDate,dailyFromTurn},next.turn))add('monthly_close','Fechamento mensal',`Mês de ${closedMonth.format(campaignTimeAt(startDate,0,next.turn-1,dailyFromTurn))} encerrado. Nenhuma despesa operacional contratada nesta fase.`);
 return {state:next,summary:{turn:next.turn,date:gameDate(startDate,next.turn,dailyFromTurn),events,stateHash:hash}};
}
