const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')

// The application bundles ES modules; this repository's root Node package is
// CommonJS, so load the pure helper with the same esbuild path as the app.
const bundle=buildSync({entryPoints:['src/game/side-gate-sight.js'],bundle:true,write:false,platform:'node',format:'cjs'}).outputFiles[0].text
const loaded={exports:{}}
Function('module','exports',bundle)(loaded,loaded.exports)
const {SIDE_GATE_OCCLUDERS,segmentIntersectsBox,hasLineOfSight,canSeeSideGatePlayer}=loaded.exports

assert.equal(SIDE_GATE_OCCLUDERS.length,5)
assert.equal(canSeeSideGatePlayer({x:-51,z:44.57},{x:-46.1,z:49}),true,'the open gate corridor remains visible')
assert.equal(canSeeSideGatePlayer({x:-50,z:40},{x:-48,z:40}),false,'the covered ramp wall blocks standing eyes')

const acrossLowWall={teacher:{x:-41.5,z:51.5},player:{x:-41.5,z:53.5}}
assert.equal(canSeeSideGatePlayer(acrossLowWall.teacher,acrossLowWall.player),true,'standing eyes see over the 1.42 m wall')
assert.equal(canSeeSideGatePlayer(acrossLowWall.teacher,acrossLowWall.player,{crouching:true}),false,'crouching eyes are hidden behind the same wall')
assert.equal(canSeeSideGatePlayer(acrossLowWall.teacher,acrossLowWall.player,{crouching:true,groundHeight:()=>.3}),true,'height is measured in world coordinates')

const box={minX:2,maxX:3,minY:0,maxY:2,minZ:-1,maxZ:1}
assert.equal(segmentIntersectsBox({x:0,y:1,z:0},{x:1,y:1,z:0},box),false,'a wall beyond the target is ignored')
assert.equal(segmentIntersectsBox({x:0,y:1,z:0},{x:4,y:1,z:0},box),true,'a wall between the eyes blocks sight')
assert.equal(hasLineOfSight({x:0,y:3,z:0},{x:4,y:3,z:0},[box]),true,'sight can pass over an opaque wall')

console.log('Side-gate sight: clear corridor, full wall, low cover and finite rays passed')
