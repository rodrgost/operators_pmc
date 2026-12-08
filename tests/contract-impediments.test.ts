import {describe,it,expect} from 'vitest'
import {contractImpediments} from '../apps/web/utils/contractImpediments.ts'
const contract={status:'available',type:'recovery',minimumOperators:2,requiredEquipment:[],returnObjective:{kind:'cargo',units:19,modes:['airplane']}}
const empty={inventory:[],garage:{fleet:[]}}
describe('impedimentos no quadro de contratos',()=>{
 it('prioriza execução por rival',()=>{
  expect(contractImpediments({...contract,status:'rival_active',rival:{name:'Iron Shield'}},empty)).toEqual(['Em execução por rival · Iron Shield'])
 })
 it('informa transporte obrigatório ausente',()=>{
  expect(contractImpediments(contract,empty)).toEqual(['Sem transporte disponível · Avião'])
 })
 it('respeita avião fornecido pelo cliente',()=>{
  expect(contractImpediments({...contract,type:'extraction',returnObjective:{kind:'passengers',people:5,modes:['airplane'],clientVehicleCatalogId:'airplane-3'}},empty)).toEqual([])
 })
 it('distingue kit ausente de kit reservado para outra mobilização',()=>{
  const c={...contract,returnObjective:null,requiredEquipment:['recon']}
  expect(contractImpediments(c,empty)[0]).toContain('Falta kit')
  const logistics={...empty,inventory:[{id:'kit',category:'recon',quality:1,ready:true,missionWeight:1}]}
  expect(contractImpediments(c,logistics)).toEqual([])
  expect(contractImpediments(c,logistics,[{kind:'start',command:{equipmentIds:['kit']}}])[0]).toContain('indisponível')
 })
 it('exige a qualidade mínima do reconhecimento e permite acesso a pé',()=>{
  const c={...contract,type:'reconnaissance',returnObjective:{kind:'survey',minimumKitQuality:2,modes:['foot']}}
  expect(contractImpediments(c,{...empty,inventory:[{category:'recon',quality:1,ready:true}]})).toEqual(['Falta kit de Reconhecimento II'])
 })
 it('verifica capacidade e reservas de veículos',()=>{
  const logistics={...empty,garage:{fleet:[{id:'plane',catalogId:'airplane-3',type:'airplane',ready:true,missionTypes:null}]}}
  expect(contractImpediments(contract,logistics)).toEqual([])
  expect(contractImpediments(contract,logistics,[{kind:'start',command:{vehicleId:'plane'}}])).toEqual(['Sem transporte disponível · Avião'])
  expect(contractImpediments({...contract,minimumOperators:100},logistics)).toEqual(['Transporte sem capacidade para equipe e carga obrigatória'])
 })
})
