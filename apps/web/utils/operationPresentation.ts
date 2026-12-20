// Current assignments only. An archived mission must not inherit today's inventory.
export interface MissionResource {
 id: string
 missionId?: string | null
 name: string
 category?: string
 condition?: number
 supplies?: number
}
interface MissionLogistics {
 inventory?: MissionResource[]
 garage?: { fleet?: MissionResource[] }
}
export function assignedMissionResources(
 mission: {id: string; endedTurn?: number | null},
 logistics?: MissionLogistics | null,
) {
 if(mission.endedTurn!=null||!logistics)return {}
 return {
  kits:logistics.inventory?.filter(item=>item.missionId===mission.id),
  vehicles:logistics.garage?.fleet?.filter(item=>item.missionId===mission.id),
 }
}
