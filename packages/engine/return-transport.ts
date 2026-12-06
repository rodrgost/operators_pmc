import type {VehicleFamily} from './garage.ts';

export type TransportMode = 'foot' | VehicleFamily;
export type ReturnObjective =
 | {kind:'cargo'; name:string; units:number; modes:readonly TransportMode[]}
 | {kind:'passengers'; people:number; modes:readonly TransportMode[]; clientVehicleCatalogId?:string};

interface ContractScope {
 objective:ReturnObjective;
 difficulty:number;
 premiumCents:number;
}

const recoveryScopes:ContractScope[]=[
 {objective:{kind:'cargo',name:'Módulo portátil',units:2,modes:['foot','car','airplane']},difficulty:0,premiumCents:0},
 {objective:{kind:'cargo',name:'Gerador industrial',units:14,modes:['car','airplane']},difficulty:6,premiumCents:350000},
 {objective:{kind:'cargo',name:'Unidade industrial de grande porte',units:19,modes:['airplane']},difficulty:10,premiumCents:700000},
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

export function contractReturnScope(type:string,variant:number):ContractScope|null {
 const scopes=type==='recovery'?recoveryScopes:type==='rescue'?rescueScopes:type==='extraction'?extractionScopes:null;
 return scopes?.[variant%scopes.length]??null;
}

export function returnObjectiveText(objective:ReturnObjective,type:string) {
 return objective.kind==='cargo'
  ? 'Recuperar e entregar o equipamento: '+objective.name+'.'
  : (type==='extraction'?'Evacuar e entregar ao cliente ':'Resgatar e trazer de volta ')+objective.people+' pessoas.';
}

export const transportModeLabels:Record<TransportMode,string>={
 foot:'A pé',car:'Terrestre',helicopter:'Helicóptero',airplane:'Avião',
};

export function returnCapacity(objective:ReturnObjective,mode:TransportMode,operators:number,kits:number,seatLimit:number,loadLimit:number) {
 const reservedSeats=objective.kind==='passengers'?objective.people:0;
 const reservedLoad=objective.kind==='cargo'?objective.units:0;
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
}
