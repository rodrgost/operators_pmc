import type {VehicleFamily} from './garage.ts';

export type TransportMode = 'foot' | VehicleFamily;
export interface SurveyObjective {
 kind:'survey';
 sites:number;
 detail:'básico'|'detalhado'|'especializado';
 minimumKitQuality:1|2|3;
 minimumPerception:number;
 modes:readonly TransportMode[];
}
export type ReturnObjective =
 | {kind:'cargo'; name:string; units:number; modes:readonly TransportMode[]; explosiveHazard?:boolean; escortCarrier?:'client'|'company'}
 | {kind:'passengers'; people:number; modes:readonly TransportMode[]; clientVehicleCatalogId?:string}
 | SurveyObjective;

interface ContractScope {
 objective:ReturnObjective;
 difficulty:number;
 premiumCents:number;
}

const recoveryScopes:ContractScope[]=[
 {objective:{kind:'cargo',name:'Módulo portátil',units:2,modes:['foot','car','airplane']},difficulty:0,premiumCents:0},
 {objective:{kind:'cargo',name:'Gerador industrial',units:14,modes:['car','airplane']},difficulty:6,premiumCents:350000},
 {objective:{kind:'cargo',name:'Unidade industrial de grande porte',units:19,explosiveHazard:true,modes:['airplane']},difficulty:10,premiumCents:700000},
];
const rescueScopes:ContractScope[]=[
 {objective:{kind:'passengers',people:2,modes:['car','helicopter']},difficulty:0,premiumCents:0},
 {objective:{kind:'passengers',people:5,modes:['helicopter']},difficulty:7,premiumCents:500000},
 {objective:{kind:'passengers',people:5,modes:['airplane']},difficulty:7,premiumCents:500000},
 {objective:{kind:'passengers',people:5,modes:['helicopter','airplane']},difficulty:7,premiumCents:500000},
];

const extractionScopes:ContractScope[]=[
 {objective:{kind:'passengers',people:3,modes:['car'],clientVehicleCatalogId:'car-3'},difficulty:0,premiumCents:0},
 {objective:{kind:'passengers',people:5,modes:['helicopter','airplane']},difficulty:6,premiumCents:500000},
 {objective:{kind:'passengers',people:5,modes:['airplane'],clientVehicleCatalogId:'airplane-3'},difficulty:4,premiumCents:250000},
 {objective:{kind:'passengers',people:4,modes:['car']},difficulty:3,premiumCents:250000},
];

const escortScopes:ContractScope[]=[
 {objective:{kind:'cargo',name:'Suprimentos do comboio',units:8,modes:['foot','car'],escortCarrier:'client'},difficulty:0,premiumCents:0},
 {objective:{kind:'cargo',name:'Material de campo',units:6,modes:['car'],escortCarrier:'company'},difficulty:2,premiumCents:150000},
 {objective:{kind:'cargo',name:'Equipamento de infraestrutura',units:12,modes:['car'],escortCarrier:'company'},difficulty:5,premiumCents:350000},
];

const surveyScopes:ContractScope[]=[
 {objective:{kind:'survey',sites:1,detail:'básico',minimumKitQuality:1,minimumPerception:0,modes:['foot','car','helicopter']},difficulty:0,premiumCents:0},
 {objective:{kind:'survey',sites:3,detail:'detalhado',minimumKitQuality:2,minimumPerception:55,modes:['foot','car','helicopter']},difficulty:5,premiumCents:250000},
 {objective:{kind:'survey',sites:5,detail:'especializado',minimumKitQuality:3,minimumPerception:65,modes:['helicopter']},difficulty:9,premiumCents:600000},
];

export function contractReturnScope(type:string,variant:number):ContractScope|null {
 const scopes=type==='recovery'?recoveryScopes:type==='rescue'?rescueScopes:type==='extraction'?extractionScopes:type==='escort'?escortScopes:type==='reconnaissance'?surveyScopes:null;
 return scopes?.[variant%scopes.length]??null;
}

export function returnObjectiveText(objective:ReturnObjective,type:string) {
 if(objective.kind==='survey'){
  const location=objective.sites===1?' local.':' locais.';
  const access=objective.modes.length===1&&objective.modes[0]==='helicopter'?' Os locais só têm acesso por helicóptero.':'';
  return 'Entregar um levantamento '+objective.detail+' de '+objective.sites+location+access;
 }
 if(objective.kind==='cargo'&&objective.escortCarrier){
  return objective.escortCarrier==='client'
   ? 'Acompanhar o comboio do cliente e confirmar a entrega: '+objective.name+'.'
   : 'Transportar e entregar a carga na frota da companhia: '+objective.name+'.';
 }
 return objective.kind==='cargo'
  ? 'Recuperar e entregar o equipamento: '+objective.name+'.'+(objective.explosiveHazard?' A área apresenta ameaça explosiva; exige kit de explosivos.':'')
  : (type==='extraction'?'Evacuar e entregar ao cliente ':'Resgatar e trazer de volta ')+objective.people+' pessoas.';
}

export const transportModeLabels:Record<TransportMode,string>={
 foot:'A pé',car:'Terrestre',helicopter:'Helicóptero',airplane:'Avião',
};

export function returnCapacity(objective:ReturnObjective,mode:TransportMode,operators:number,kits:number,seatLimit:number,loadLimit:number) {
 const reservedSeats=objective.kind==='passengers'?objective.people:0;
 const reservedLoad=objective.kind==='cargo'&&objective.escortCarrier!=='client'?objective.units:0;
 return {
  compatible:objective.modes.includes(mode),
  seats:{used:operators,reserved:reservedSeats,limit:seatLimit,free:seatLimit-operators-reservedSeats},
  load:{used:kits,reserved:reservedLoad,limit:loadLimit,free:loadLimit-kits-reservedLoad},
 };
}

export interface ReturnPlan {
 objective:ReturnObjective;
 vehicleId:string|null;
 transport:TransportMode;
 capacity:ReturnType<typeof returnCapacity>;
 secured?:boolean;
 passengersArrived?:number;
 surveyedSites?:number;
}

export function surveySpecialistReady(objective:SurveyObjective,crew:readonly {specialization?:string;attributes?:{perception?:number}}[]){
 return objective.minimumPerception===0||crew.some(operator=>['sniper','drone'].includes(operator.specialization??'')
  &&(operator.attributes?.perception??0)>=objective.minimumPerception);
}
