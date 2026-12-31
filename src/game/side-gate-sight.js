// Opaque pieces around the southwest side gate. Bounds come from the same
// world-space boxes used by west-link.js and dec18-route.js. Grilles, rails,
// planting, paving and the slatted gate leaf are intentionally omitted.
export const SIDE_GATE_OCCLUDERS=Object.freeze([
 // west-link.js: b(-49.09,1.10,37.035,.18,4.34,12.67,stone)
 Object.freeze({name:'covered-ramp-west-wall',minX:-49.18,maxX:-49.00,minY:-1.07,maxY:3.27,minZ:30.70,maxZ:43.37}),
 // dec18-route.js: wall(-43.83,-39.82,52.45,52.62,.06,1.36,stone)
 Object.freeze({name:'narrow-ramp-low-wall',minX:-43.83,maxX:-39.82,minY:.06,maxY:1.42,minZ:52.45,maxZ:52.62}),
 // dec18-route.js: wall(-43.82,-43.64,49.93,52.58,.06,returnCap-.11,stone)
 Object.freeze({name:'narrow-ramp-return-wall',minX:-43.82,maxX:-43.64,minY:.06,maxY:1.54,minZ:49.93,maxZ:52.58}),
 // dec18-route.js: wall(-43.5,-34.85,54.36,54.56,.06,1.44,stone)
 Object.freeze({name:'outer-street-wall',minX:-43.50,maxX:-34.85,minY:.06,maxY:1.50,minZ:54.36,maxZ:54.56}),
 // dec18-route.js: wall(-50.35,-48.73,53.9,54.2,.42,1.33,stone)
 Object.freeze({name:'gate-west-solid-wall',minX:-50.35,maxX:-48.73,minY:.42,maxY:1.75,minZ:53.90,maxZ:54.20})
])

export const STANDING_EYE_HEIGHT=1.65
export const CROUCHING_EYE_HEIGHT=1.05

// A slab intersection against the finite segment. This tests actual height,
// so a low wall can hide a crouching player without hiding a standing player.
export function segmentIntersectsBox(from,to,box){
 let near=0,far=1
 for(const axis of ['X','Y','Z']){
  const key=axis.toLowerCase(),origin=from[key],step=to[key]-origin
  const min=box['min'+axis],max=box['max'+axis]
  if(Math.abs(step)<1e-9){
   if(origin<min||origin>max)return false
   continue
  }
  const a=(min-origin)/step,b=(max-origin)/step
  near=Math.max(near,Math.min(a,b))
  far=Math.min(far,Math.max(a,b))
  if(far<near)return false
 }
 // Ignore contact at the two eyes, which may lie against an estimated wall.
 return far>1e-4&&near<1-1e-4
}

export function hasLineOfSight(teacherEye,playerEye,occluders=SIDE_GATE_OCCLUDERS){
 return !occluders.some(box=>segmentIntersectsBox(teacherEye,playerEye,box))
}

/** teacher/player y, when supplied, is the walking-surface height. */
export function canSeeSideGatePlayer(teacher,player,{crouching=false,groundHeight=()=>0,occluders=SIDE_GATE_OCCLUDERS}={}){
 const foot=point=>Number.isFinite(point.y)?point.y:groundHeight(point.x,point.z)
 return hasLineOfSight(
  {x:teacher.x,y:foot(teacher)+STANDING_EYE_HEIGHT,z:teacher.z},
  {x:player.x,y:foot(player)+(crouching?CROUCHING_EYE_HEIGHT:STANDING_EYE_HEIGHT),z:player.z},
  occluders
 )
}
