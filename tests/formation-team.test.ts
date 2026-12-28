import {expect,it} from 'vitest'
import {formationSeats,missingSpecialties,teamStrengths} from '../apps/web/utils/formationTeam.ts'
import {vehicleCatalog} from '../packages/engine/garage.ts'
import operations from '../packages/rules/operations.json' with {type:'json'}

const car=vehicleCatalog.filter(vehicle=>vehicle.type==='car').sort((a,b)=>a.operatorCapacity-b.operatorCapacity)[0]!
const ready=[{catalogId:car.id,name:car.name,type:car.type}]

it('vagas: a pé vale o limite da formação, mesmo com veículo menor na garagem',()=>{
 expect(formationSeats(null,2,ready)).toMatchObject({limit:operations.maxMembers,transport:'A pé',short:false})
})

it('vagas: sem transporte apto, mantém só o mínimo e avisa',()=>{
 expect(formationSeats({kind:'passengers',people:2,modes:['car']},3,[])).toEqual({limit:3,reserved:2,transport:null,seats:0,short:true})
})

it('vagas: desconta os passageiros e nunca fica abaixo do mínimo do contrato',()=>{
 const objective={kind:'passengers' as const,people:car.operatorCapacity-1,modes:['car' as const]}
 expect(formationSeats(objective,2,ready)).toMatchObject({limit:2,seats:1,short:true,transport:car.name})
 expect(formationSeats(objective,2,ready,{id:car.id,name:'Carro do cliente'}).transport).toBe('Carro do cliente')
})

it('forças: combina os dois melhores de cada atributo como o motor',()=>{
 const crew=[{attributes:{combat:50}},{attributes:{combat:80}},{attributes:{combat:10}}]
 const expected=Math.round(80*operations.bestSpecialistWeight+50*operations.secondSpecialistWeight)
 expect(teamStrengths([['combat',.4]],crew)).toEqual([{key:'combat',value:expected}])
 expect(teamStrengths([['combat',.4]],crew.slice(1,2))[0]!.value).toBe(80)
 expect(teamStrengths([['combat',.4]],[])[0]!.value).toBe(0)
})

it('especialidades: lista as úteis para a missão que ninguém cobre',()=>{
 expect(missingSpecialties('recovery',[]).map(rule=>rule.specialization)).toEqual(['explosives'])
 expect(missingSpecialties('recovery',[{specialization:'explosives'}])).toEqual([])
})
