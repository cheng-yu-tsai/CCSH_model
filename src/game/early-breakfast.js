import * as T from 'three'
import {canSeeSideGatePlayer} from './side-gate-sight.js'

// The black side gate is closed in the campus model. Breakfast is passed
// across its fence from the walkable inner side; both exits follow modelled paths.
const DEFAULT_LAYOUT={
 start:{x:-46.1,z:49,yaw:Math.PI,pitch:.08},
 breakfast:{x:-46.1,z:53.43},
 instructor:{x:-51,z:44.57},
 escapes:[
  {x:-36.1,z:53.43,name:'紅磚步道'},
  {x:-46.1,z:39.67,name:'有頂寬坡'}
 ]
}
const INTERACT_DISTANCE=2.15
const ESCAPE_DISTANCE=2.15
const ESCAPE_GAP=7.5
const CATCH_DISTANCE=1.2
const PATROL_DELAY=1.5
const PATROL_SPEED=.75
const LOST_SIGHT_SECONDS=3
const CHASE_CALM_DISTANCE=9
const MORNING_START=7*3600+55*60
const MORNING_END=8*3600
const CLOCK_RATE=4 // Seventy-five real seconds from 07:55 to 08:00.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const isTerminal=phase=>['won','escaped','caught','late','pleaded'].includes(phase)
const clockText=seconds=>{
 const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=Math.floor(seconds%60)
 return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')
}

/**
 * Opt-in side-gate encounter. The host owns walking, collision and rendering.
 * getPlayer returns {x,z,yaw,deck,active,topView}; teleport resets walking mode.
 * groundHeight returns a surface height. canMove checks instructor collisions.
 * layout may override start, breakfast, instructor and two escape points.
 */
export function createEarlyBreakfast({scene,getPlayer,teleport,groundHeight,canMove=()=>true,onExit=()=>{},layout={}}){
 const START={...DEFAULT_LAYOUT.start,...layout.start}
 const BREAKFAST={...DEFAULT_LAYOUT.breakfast,...layout.breakfast}
 const INSTRUCTOR={...DEFAULT_LAYOUT.instructor,...layout.instructor}
 const PATROL_END={x:INSTRUCTOR.x,z:INSTRUCTOR.z+5.18}
 const ESCAPES=(layout.escapes?.length>=2?layout.escapes:DEFAULT_LAYOUT.escapes).slice(0,2).map((point,i)=>({
  ...DEFAULT_LAYOUT.escapes[i],...point
 }))

 const root=new T.Group()
 root.name='early-breakfast'
 root.visible=false
 scene.add(root)
 const materials=new Set(),geometries=new Set(),textures=new Set()
 const mat=(color,options={})=>{
  const m=new T.MeshStandardMaterial({color,roughness:.8,...options});materials.add(m);return m
 }
 const basic=(color,options={})=>{
  const m=new T.MeshBasicMaterial({color,...options});materials.add(m);return m
 }
 const geo=g=>{geometries.add(g);return g}
 const box=geo(new T.BoxGeometry(1,1,1)),sphere=geo(new T.SphereGeometry(1,16,12))
 const cylinder=geo(new T.CylinderGeometry(1,1,1,24)),ring=geo(new T.TorusGeometry(1,.07,8,48))
 const mesh=(parent,g,m,x,y,z,sx=1,sy=1,sz=1)=>{
  const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o
 }
 const surface=(x,z)=>{
  const h=groundHeight(x,z)
  return Number.isFinite(h)?h:0
 }
 function sign(text,background,foreground='#fff'){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
  const c=canvas.getContext('2d')
  c.fillStyle=background;c.fillRect(4,4,504,120)
  c.strokeStyle=foreground;c.lineWidth=4;c.strokeRect(4,4,504,120)
  c.fillStyle=foreground;c.textAlign='center';c.textBaseline='middle';c.font='bold 52px system-ui, sans-serif'
  c.fillText(text,256,66,470)
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;textures.add(texture)
  const material=new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false});materials.add(material)
  const sprite=new T.Sprite(material);sprite.scale.set(3.7,.93,1);return sprite
 }

 const food=new T.Group();root.add(food)
 const wood=mat(0x805d42),cream=mat(0xf8e9c8),bread=mat(0xeeb85f),filling=mat(0x789c51),red=mat(0xd85b4c)
 mesh(food,box,wood,0,.43,0,1.3,.1,.9)
 for(const x of [-.48,.48])for(const z of [-.28,.28])mesh(food,box,wood,x,.2,z,.07,.4,.07)
 mesh(food,box,cream,-.17,.51,0,.72,.035,.52)
 mesh(food,box,bread,-.17,.56,0,.46,.07,.32)
 mesh(food,box,filling,-.17,.61,0,.45,.035,.32)
 mesh(food,box,bread,-.17,.66,0,.46,.07,.32)
 mesh(food,box,red,.4,.65,0,.22,.35,.22)
 mesh(food,box,cream,.4,.84,0,.12,.035,.12)
 const foodRing=mesh(food,ring,basic(0xffd866),0,.04,0,1.08,1.08,1.08);foodRing.rotation.x=-Math.PI/2
 const foodSign=sign('側門早餐','#ad6a20');foodSign.scale.set(2.15,.54,1);foodSign.position.y=2.05;food.add(foodSign)

 const safe=ESCAPES.map(point=>{
  const group=new T.Group();root.add(group)
  const ringMesh=mesh(group,ring,basic(0x68f7cb),0,.05,0,1.55,1.55,1.55);ringMesh.rotation.x=-Math.PI/2
  mesh(group,cylinder,basic(0x5bf4c2,{transparent:true,opacity:.18,depthWrite:false}),0,1.35,0,.16,2.7,.16)
  const label=sign(point.name,'#087e68');label.position.y=3.0;group.add(label)
  return {point,group,ring:ringMesh}
 })

 const instructor=new T.Group();root.add(instructor)
 const uniform=mat(0x294a68),dark=mat(0x1c2e45),skin=mat(0xe7b58e),hair=mat(0x34312f),light=mat(0xe9dfcc)
 mesh(instructor,box,uniform,0,1.14,0,.63,.72,.34)
 mesh(instructor,box,light,0,1.28,-.178,.1,.4,.02)
 mesh(instructor,sphere,skin,0,1.75,0,.24,.28,.22)
 mesh(instructor,sphere,hair,0,1.91,.015,.245,.13,.225)
 for(const x of [-.09,.09])mesh(instructor,sphere,dark,x,1.77,-.204,.025,.025,.018)
 const arms=[],legs=[]
 for(const side of [-1,1]){
  const arm=new T.Group();arm.position.set(side*.4,1.42,0);instructor.add(arm)
  mesh(arm,box,uniform,0,-.25,0,.19,.53,.22)
  mesh(arm,sphere,skin,0,-.55,0,.1,.11,.1);arms.push(arm)
  const leg=new T.Group();leg.position.set(side*.17,.79,0);instructor.add(leg)
  mesh(leg,box,dark,0,-.32,0,.25,.65,.25)
  mesh(leg,box,dark,0,-.68,-.05,.27,.12,.38);legs.push(leg)
 }
 const teacherSigns={
  white:sign('教官巡查','#f6f7f3','#273d49'),
  yellow:sign('教官起疑','#e6ab24','#422a14'),
  red:sign('教官追來','#ab3336')
 }
 Object.values(teacherSigns).forEach(label=>{label.position.y=2.43;instructor.add(label)})
 const alertMaterial=basic(0xf6f7f3)
 const teacherRing=mesh(instructor,ring,alertMaterial,0,.04,0,1.25,1.25,1.25);teacherRing.rotation.x=-Math.PI/2

 const style=document.createElement('style')
 style.textContent=`
 #breakfast-game[hidden],#breakfast-game [hidden]{display:none!important}
 #breakfast-game{position:fixed;z-index:20;top:16px;left:50%;transform:translateX(-50%);width:min(420px,calc(100vw - 28px));box-sizing:border-box;background:#102e2df2;color:#f6fff8;border:1px solid #ffffff3d;border-radius:16px;padding:12px 14px;box-shadow:0 8px 32px #10241c5c;font:14px system-ui,sans-serif;pointer-events:auto}
 #breakfast-game *{box-sizing:border-box}
 #breakfast-game .breakfast-top,#breakfast-game .breakfast-bottom,#breakfast-game .breakfast-stance{display:flex;align-items:center;gap:7px}
 #breakfast-game .breakfast-top{justify-content:space-between}
 #breakfast-game .breakfast-kicker{color:#b5e8cd;font-size:12px;font-weight:800;white-space:nowrap}
 #breakfast-game .breakfast-controls{display:flex;gap:4px}
 #breakfast-game button{margin:0;padding:6px 9px;border:0;border-radius:8px;background:#ffffff1d;color:white;font:600 12px system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
 #breakfast-game button:hover,#breakfast-game button[aria-pressed="true"]{background:#d0f6dd;color:#123a30}
 #breakfast-game .breakfast-title{font-size:19px;font-weight:800;margin:6px 0 2px}
 #breakfast-game .breakfast-copy{color:#dbebe1;line-height:1.42;min-height:20px}
 #breakfast-game .breakfast-meter{display:flex;align-items:center;gap:8px;margin-top:8px}
 #breakfast-game .breakfast-alert-chip{min-width:88px;padding:4px 7px;border-radius:7px;text-align:center;font-size:12px;font-weight:800;background:#f6f7f3;color:#273d49}
 #breakfast-game .breakfast-alert-chip[data-level="yellow"]{background:#e6ab24;color:#422a14}
 #breakfast-game .breakfast-alert-chip[data-level="red"]{background:#ab3336;color:white}
 #breakfast-game .breakfast-meter-track{height:7px;flex:1;border-radius:7px;overflow:hidden;background:#ffffff21}
 #breakfast-game .breakfast-meter-fill{height:100%;width:0;background:#f6f7f3;transition:width .12s,background .12s}
 #breakfast-game .breakfast-meter-fill[data-level="yellow"]{background:#e6ab24}
 #breakfast-game .breakfast-meter-fill[data-level="red"]{background:#eb5856}
 #breakfast-game .breakfast-routes{color:#a8f2d6;font-size:12px;font-weight:700;margin-top:7px}
 #breakfast-game .breakfast-bottom{margin-top:8px}
 #breakfast-game .breakfast-arrow{display:inline-block;color:#ffdb80;font-size:22px;font-weight:800;line-height:1;transform-origin:center}
 #breakfast-game .breakfast-distance{flex:1;color:#ffe6ab;font-weight:700}
 #breakfast-game .breakfast-action{background:#ffdb80;color:#253b2d;font-size:13px;min-height:36px;padding:7px 12px}
 #breakfast-game .breakfast-action:disabled{background:#ffffff1a;color:#ffffff80;cursor:default}
 #breakfast-game .breakfast-alert{margin-top:6px;color:#ffb5a6;font-size:12px;font-weight:700}
 #breakfast-game .breakfast-stance{margin-top:7px;justify-content:flex-end}
 #breakfast-game .breakfast-stance button{background:#ffffff16}
 #breakfast-game .breakfast-plead{display:block;width:100%;margin-top:10px;background:#ffdb80;color:#253b2d;font-size:13px;white-space:normal}
 @media(max-width:650px){#breakfast-game{top:8px;padding:9px 11px;width:min(390px,calc(100vw - 16px))}#breakfast-game .breakfast-title{font-size:17px}#breakfast-game .breakfast-copy{font-size:13px}#breakfast-game button{min-height:36px}#breakfast-game .breakfast-action{min-height:40px}}
 `
 document.head.append(style)
 const hud=document.createElement('section');hud.id='breakfast-game';hud.hidden=true
 hud.setAttribute('aria-label','側門早餐遊戲')
 hud.innerHTML=`<div class="breakfast-top"><span class="breakfast-kicker"><span data-clock>07:55:00</span>　側門任務</span><div class="breakfast-controls"><button type="button" data-restart>重新開始</button><button type="button" data-exit>退出</button></div></div>
 <div class="breakfast-title" data-title aria-live="polite"></div><div class="breakfast-copy" data-copy></div>
 <div class="breakfast-meter"><span class="breakfast-alert-chip" data-alert-chip data-level="white">白｜未發現</span><div class="breakfast-meter-track"><div class="breakfast-meter-fill" data-meter data-level="white"></div></div></div>
 <div class="breakfast-routes" data-routes hidden></div>
 <div class="breakfast-bottom"><span class="breakfast-arrow" data-arrow aria-hidden="true">↑</span><span class="breakfast-distance" data-distance></span><button class="breakfast-action" type="button" data-action>拿早餐 F</button></div>
 <div class="breakfast-alert" data-alert></div>
 <div class="breakfast-stance"><button type="button" data-crouch aria-pressed="false">蹲下 C / Ctrl</button><button type="button" data-sprint aria-pressed="false">快跑 Shift</button></div>
 <button class="breakfast-plead" type="button" data-plead hidden>辯解：教官，這外送是我幫班導訂的！</button>`
 document.body.append(hud)
 const el=selector=>hud.querySelector(selector)
 const title=el('[data-title]'),copy=el('[data-copy]'),clock=el('[data-clock]')
 const arrow=el('[data-arrow]'),distanceLabel=el('[data-distance]'),routes=el('[data-routes]')
 const alertText=el('[data-alert]'),alertChip=el('[data-alert-chip]'),meter=el('[data-meter]')
 const action=el('[data-action]'),crouchButton=el('[data-crouch]'),sprintButton=el('[data-sprint]'),pleadButton=el('[data-plead]')

 let running=false,phase='seek',alertLevel='white',suspicion=0,detected=false,carrying=false,pickedOnTime=false
 let elapsed=0,animationTime=0,lostSightFor=0,notice='',noticeFor=0,spokenCallout=false,exitReached=false
 let lastSeen=null,playerVisible=false,patrolTarget=1,patrolWait=0
 let crouchToggle=false,controlHeld=false,peekLeft=false,peekRight=false,mobileSprint=false
 let lastTitle='',lastCopy=''
 const crouching=()=>running&&(crouchToggle||controlHeld)
 const peeking=()=>running?Number(peekRight)-Number(peekLeft):0
 const canSee=p=>canSeeSideGatePlayer(instructor.position,p,{crouching:crouching(),groundHeight:surface})
 function status(name,detail){
  if(lastTitle!==name){title.textContent=name;lastTitle=name}
  if(lastCopy!==detail){copy.textContent=detail;lastCopy=detail}
 }
 function setNotice(message,seconds=3){notice=message;noticeFor=seconds}
 function speakCallout(){
  if(spokenCallout)return
  spokenCallout=true
  // Browser speech is optional. The same line remains visible in the HUD.
  try{
   if(window.speechSynthesis&&typeof SpeechSynthesisUtterance==='function'){
    const line=new SpeechSynthesisUtterance('同學，等一下！')
    line.lang='zh-TW';line.rate=1.05
    window.speechSynthesis.speak(line)
   }
  }catch{}
 }
 function setAlert(level){
  if(level==='red')detected=true
  if(level==='yellow')speakCallout()
  alertLevel=level
  for(const [name,label] of Object.entries(teacherSigns))label.visible=name===level
  alertMaterial.color.setHex(level==='white'?0xf6f7f3:level==='yellow'?0xe6ab24:0xeb5856)
  alertChip.dataset.level=level;meter.dataset.level=level
  alertChip.textContent=level==='white'?'白｜未發現':level==='yellow'?'黃｜起疑':'紅｜暴露'
 }
 function moveInstructorToward(target,speed,dt){
  const x=instructor.position.x,z=instructor.position.z
  const dx=target.x-x,dz=target.z-z,d=Math.hypot(dx,dz)
  if(d<.05)return
  instructor.rotation.y=Math.atan2(-dx,-dz)
  const step=Math.min(speed*dt,d),sx=step*dx/d,sz=step*dz/d
  let nextX=x,nextZ=z
  if(canMove(x,z,x+sx,z+sz)){nextX+=sx;nextZ+=sz}
  else{
   if(canMove(x,z,x+sx,z))nextX+=sx
   if(canMove(nextX,z,nextX,z+sz))nextZ+=sz
  }
  instructor.position.set(nextX,surface(nextX,nextZ),nextZ)
  const stride=Math.sin(animationTime*(speed>3?11:6))*(speed>3?.42:.18)
  legs[0].rotation.x=stride;legs[1].rotation.x=-stride
  arms[0].rotation.x=-stride;arms[1].rotation.x=stride
 }
 function patrol(dt){
  if(elapsed<PATROL_DELAY)return
  if(patrolWait>0){patrolWait=Math.max(0,patrolWait-dt);return}
  const target=patrolTarget?PATROL_END:INSTRUCTOR
  if(distance(instructor.position,target)<.08){
   patrolTarget=1-patrolTarget
   patrolWait=patrolTarget?0.6:1.5
   arms.forEach(a=>a.rotation.x=0);legs.forEach(a=>a.rotation.x=0)
   return
  }
  moveInstructorToward(target,PATROL_SPEED,dt)
 }
 function resetObjects(){
  food.position.set(BREAKFAST.x,surface(BREAKFAST.x,BREAKFAST.z),BREAKFAST.z)
  for(const {point,group} of safe){group.position.set(point.x,surface(point.x,point.z),point.z);group.visible=false}
  instructor.position.set(INSTRUCTOR.x,surface(INSTRUCTOR.x,INSTRUCTOR.z),INSTRUCTOR.z)
  instructor.rotation.set(0,0,0)
  arms.forEach(a=>a.rotation.x=0);legs.forEach(a=>a.rotation.x=0)
  food.visible=true
  setAlert('white')
 }
 function start(){
  running=true;phase='seek';suspicion=0;detected=false;carrying=false;pickedOnTime=false
  elapsed=0;animationTime=0;lostSightFor=0;notice='';noticeFor=0;spokenCallout=false;exitReached=false
  lastSeen=null;playerVisible=false;patrolTarget=1;patrolWait=0
  crouchToggle=false;controlHeld=false;peekLeft=false;peekRight=false;mobileSprint=false
  lastTitle='';lastCopy='';resetObjects()
  root.visible=true;hud.hidden=false
  teleport({...START})
  root.updateMatrixWorld(true)
  updateHud(getPlayer())
 }
 function setPhase(next){
  phase=next
  if(next==='won')setNotice('08:00 前拿到早餐，教官沒有發現你。')
  if(next==='escaped')setNotice('甩開追兵！這次主線已失手，但你成功脫身。')
  if(next==='caught')setNotice('教官攔住你了。')
  if(next==='late')setNotice('08:00 已到，早餐任務失手。')
 }
 function interact(){
  if(!running||phase!=='seek')return
  const p=getPlayer()
  if(!p||p.topView||p.deck!==0||p.active!==null)return
  if(distance(p,BREAKFAST)>INTERACT_DISTANCE)return
  if(MORNING_START+elapsed*CLOCK_RATE>=MORNING_END){setPhase('late');updateHud(p);return}
  phase='carry';carrying=true;pickedOnTime=true
  food.visible=false;safe.forEach(({group})=>group.visible=true)
  const d=distance(instructor.position,p)
  playerVisible=canSee(p)
  if(playerVisible)lastSeen={x:p.x,z:p.z}
  if(alertLevel!=='red'&&playerVisible&&d<(crouching()?8:16)){
   suspicion=Math.max(suspicion,crouching()?.24:.38)
   if(suspicion>=.22&&alertLevel==='white'){
    setAlert('yellow')
    setNotice('「同學，等一下！」快選一條退路；你仍然可以移動。',4)
   }
  }
  root.updateMatrixWorld(true)
  updateHud(p)
 }
 function plead(){
  if(!running||phase!=='caught'||!carrying)return
  phase='pleaded'
  setNotice('隱藏任務 03「這我幫班導買的」已解鎖。')
  updateHud(getPlayer())
 }
 function exit(){
  if(!running)return
  running=false;root.visible=false;hud.hidden=true
  controlHeld=false;peekLeft=false;peekRight=false;mobileSprint=false
  onExit()
 }
 function updateHud(p){
  if(!p)return
  hud.dataset.phase=phase
  hud.dataset.alertLevel=alertLevel
  hud.dataset.detected=String(detected)
  hud.dataset.visible=String(playerVisible)
  clock.textContent=clockText(Math.min(MORNING_END,MORNING_START+Math.floor(elapsed*CLOCK_RATE)))
  meter.style.width=(alertLevel==='red'?100:Math.round(suspicion*100))+'%'
  const paused=p.topView||p.deck!==0||p.active!==null
  const finished=isTerminal(phase)
  const nearest=safe.reduce((best,entry)=>!best||distance(p,entry.point)<distance(p,best.point)?entry:best,null)
  const destination=phase==='seek'?BREAKFAST:nearest?.point||BREAKFAST
  const targetDistance=distance(p,destination)
  const teacherDistance=distance(p,instructor.position)
  const closeRedExit=phase==='carry'&&alertLevel==='red'&&exitReached&&teacherDistance<=ESCAPE_GAP
  if(phase==='seek'&&alertLevel==='red')status('被教官發現了','先甩開追逐，再到側門取早餐。')
  else if(phase==='seek'&&alertLevel==='yellow')status('教官開始注意你','蹲下或繞到遮蔽物後，等警戒下降再靠近早餐。')
  else if(phase==='seek')status('側門取早餐','到黑色側門的黃色標記，按 F 或點「拿早餐」。')
  else if(phase==='carry'&&alertLevel==='red'&&!playerVisible)status('教官正在搜尋','你躲過了視線；教官會走向最後看到你的位置。保持距離，沿退路脫身。')
  else if(phase==='carry'&&alertLevel==='red')status('同學，等一下！快跑！','教官已追來。沿紅磚步道或有頂寬坡脫身，按住 Shift 快跑。')
  else if(phase==='carry'&&detected)status('已甩開教官','沿任一條退路離開；這次主線因暴露而失手。')
  else if(phase==='carry'&&alertLevel==='yellow')status('教官開始起疑','繼續移動！走紅磚步道或有頂寬坡，避開紅色警戒。')
  else if(phase==='carry')status('早餐到手，別被發現',
   MORNING_START+elapsed*CLOCK_RATE>=MORNING_END?'你已在 08:00 前拿到早餐。沿任一退路離開，保持白色警戒。':'沿紅磚步道或有頂寬坡離開，保持白色警戒。')
  else if(phase==='won')status('主線成功：早自習的奇襲','08:00 前從側門拿到早餐，並且全程沒有暴露。')
  else if(phase==='escaped')status('甩開追兵，成功脫身','教官曾發現你，這次主線失手；可以重新開始挑戰潛行。')
  else if(phase==='caught')status('被教官抓到了',carrying?'主線失手。想好的說詞現在派上用場：按下方按鈕辯解，或重新開始。':'早餐還沒拿到，主線失手。重新開始再試一次。')
  else if(phase==='pleaded')status('隱藏任務已解鎖','主線失手，但「這我幫班導買的」已開啟：教官半信半疑，早餐先保住了。')
  else status('08:00，任務失手','早餐還沒到手。重新開始再試一次。')
  action.hidden=phase!=='seek';action.disabled=paused||targetDistance>INTERACT_DISTANCE
  pleadButton.hidden=phase!=='caught'||!carrying
  arrow.hidden=finished;distanceLabel.hidden=finished;routes.hidden=!carrying||finished
  if(!finished){
   arrow.style.transform=`rotate(${Math.atan2(destination.x-p.x,-(destination.z-p.z))+(p.yaw||0)}rad)`
   distanceLabel.textContent=phase==='seek'?'早餐 · '+Math.ceil(targetDistance)+' 公尺':'最近退路 · '+Math.ceil(targetDistance)+' 公尺'
  }
  if(!routes.hidden)routes.textContent=ESCAPES.map(route=>route.name+' '+Math.ceil(distance(p,route))+' m').join('　／　')
  crouchButton.setAttribute('aria-pressed',String(crouching()))
  sprintButton.setAttribute('aria-pressed',String(mobileSprint))
  if(paused&&!finished)alertText.textContent='請回到一樓步行模式繼續任務。'
  else if(closeRedExit)alertText.textContent='已到退路，繼續跑！教官距離 '+teacherDistance.toFixed(1)+' 公尺，拉開到 7.5 公尺才能脫身。'
  else if(noticeFor>0)alertText.textContent=notice
  else if(alertLevel==='red'&&!playerVisible&&!finished)alertText.textContent='教官暫時看不到你；拉開至少 9 公尺並躲過 3 秒，可解除追逐。'
  else if(alertLevel==='red'&&!finished)alertText.textContent='教官距離 '+Math.ceil(teacherDistance)+' 公尺'
  else alertText.textContent=''
 }
 function update(dt){
  if(!running)return
  const p=getPlayer()
  if(!p)return
  const paused=p.topView||p.deck!==0||p.active!==null
  dt=clamp(Number.isFinite(dt)?dt:0,0,.075)
  if(!paused&&!isTerminal(phase)){
   elapsed+=dt;animationTime+=dt
   noticeFor=Math.max(0,noticeFor-dt)
   if(phase==='seek'&&MORNING_START+elapsed*CLOCK_RATE>=MORNING_END)setPhase('late')
   if(!isTerminal(phase)){
    const d=distance(p,instructor.position)
     playerVisible=canSee(p)
     if(playerVisible)lastSeen={x:p.x,z:p.z}
    if(alertLevel==='red'){
      if(playerVisible&&d<CATCH_DISTANCE)setPhase('caught')
     else{
       lostSightFor=!playerVisible&&d>=CHASE_CALM_DISTANCE?lostSightFor+dt:0
       if(lostSightFor>=LOST_SIGHT_SECONDS){
        suspicion=0;lostSightFor=0;setAlert('white')
        setNotice('教官失去你的蹤影，追逐解除。選一條退路離開。',3)
      }else{
        if(playerVisible||lastSeen)moveInstructorToward(playerVisible?p:lastSeen,5.6,dt)
        if(distance(p,instructor.position)<CATCH_DISTANCE&&canSee(p)){
         playerVisible=true;lastSeen={x:p.x,z:p.z};setPhase('caught')
        }
      }
     }
    }else{
     // The starting fork is 6.6 m from the instructor. Give players time
     // to read the controls before the breakfast handoff draws attention.
     const range=(carrying?16:5)*(crouching()?.55:1)
      const rate=playerVisible&&d<range?(carrying?.38:.24)*(d<4?1.5:1)*(crouching()?.35:1):-.42
     suspicion=clamp(suspicion+dt*rate,0,1)
     const next=suspicion>=1?'red':suspicion>=.22?'yellow':'white'
     if(next!==alertLevel){
      setAlert(next)
       if(next==='yellow')setNotice(phase==='seek'?'「同學，等一下！」先避開教官的視線。':'「同學，等一下！」快選一條退路；你仍然可以移動。',4)
      if(next==='red')setNotice('暴露！教官追來了，按住 Shift 快跑。',4)
     }
      if(next==='yellow'&&d>2.5&&(playerVisible||lastSeen))moveInstructorToward(playerVisible?p:lastSeen,1.25,dt)
      if(next==='white')patrol(dt)
    }
    if(phase==='carry'){
     const reached=safe.find(({point})=>distance(p,point)<ESCAPE_DISTANCE)
     if(reached)exitReached=true
     // A runner can continue past a marker while widening the gap. Requiring
     // them to stay inside its small ring would make the northern exit unwinnable.
     if(alertLevel!=='red'&&(reached||exitReached&&detected))setPhase(detected?'escaped':'won')
     else if(alertLevel==='red'&&exitReached&&distance(p,instructor.position)>ESCAPE_GAP)setPhase('escaped')
    }
   }
  }
  for(const {ring} of safe)ring.rotation.z=animationTime*.6
  root.updateMatrixWorld(true)
  updateHud(p)
 }
 const keydown=e=>{
  if(!running||e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return
  if(e.code==='KeyF'&&!e.repeat){e.preventDefault();interact()}
  else if(e.code==='KeyR'&&!e.repeat){e.preventDefault();start()}
  else if(e.code==='Escape'&&!e.repeat){e.preventDefault();exit()}
  else if(e.code==='KeyC'&&!e.repeat){e.preventDefault();crouchToggle=!crouchToggle;updateHud(getPlayer())}
  else if(e.code==='ControlLeft'||e.code==='ControlRight'){controlHeld=true;updateHud(getPlayer())}
  else if(e.code==='KeyQ'){peekLeft=true}
  else if(e.code==='KeyE'){peekRight=true}
 }
 const keyup=e=>{
  if(e.code==='ControlLeft'||e.code==='ControlRight')controlHeld=false
  if(e.code==='KeyQ')peekLeft=false
  if(e.code==='KeyE')peekRight=false
 }
 const blur=()=>{controlHeld=false;peekLeft=false;peekRight=false;mobileSprint=false;updateHud(getPlayer())}
 action.addEventListener('click',interact)
 el('[data-restart]').addEventListener('click',start)
 el('[data-exit]').addEventListener('click',exit)
 pleadButton.addEventListener('click',plead)
 crouchButton.addEventListener('click',()=>{crouchToggle=!crouchToggle;updateHud(getPlayer())})
 sprintButton.addEventListener('click',()=>{mobileSprint=!mobileSprint;updateHud(getPlayer())})
 window.addEventListener('keydown',keydown)
 window.addEventListener('keyup',keyup)
 window.addEventListener('blur',blur)
 function dispose(){
  exit()
  window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur)
  hud.remove();style.remove();scene.remove(root)
  textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose())
 }
 return {
  start,update,interact,restart:start,exit,dispose,
  get active(){return running},
  get crouching(){return crouching()},
  get peeking(){return peeking()},
  get sprinting(){return running&&mobileSprint&&!crouching()},
  get finished(){return isTerminal(phase)},
  getState:()=>({phase,alert:alertLevel,suspicion,detected,visible:playerVisible,carrying,pickedOnTime,elapsed,clock:clockText(Math.min(MORNING_END,MORNING_START+Math.floor(elapsed*CLOCK_RATE)))})
 }
}
