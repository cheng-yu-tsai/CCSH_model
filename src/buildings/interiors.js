import * as T from 'three'

export function buildInteriors({scene,box,roofs,X,Z,views}){
 const materials=new Map(),interiors=[]
 function centerOf(name){
  const row=roofs.find(([building])=>building===name)
  if(!row)throw new Error(`Missing roof bounds for ${name}`)
  const [,left,top,right,bottom]=row
  return [X((left+right)/2),Z((top+bottom)/2)]
 }
 function room(cx,cz,width,depth,title,deck=0,floorY=0,height=3.3){
  const thickness=.32
  function panel(x,y,z,w,h,d,color){
   let material=materials.get(color)
   if(!material){
    material=new T.MeshStandardMaterial({color,roughness:.88,side:T.DoubleSide})
    materials.set(color,material)
   }
   const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material)
   mesh.position.set(x,floorY+y,z)
   mesh.castShadow=mesh.receiveShadow=true
   scene.add(mesh)
  }
  const place=(x,y,z,w,h,d,color)=>box(x,floorY+y,z,w,h,d,color)
  panel(cx,-.08,cz,width,.16,depth,0xb4ad9e)
  panel(cx,height,cz,width,.18,depth,0xe8e3d7)
  for(const side of [-1,1]){
   panel(cx+side*(width/2-thickness/2),height/2,cz,thickness,height,depth,0xe6e1d5)
  }
  panel(cx,height/2,cz-depth/2+thickness/2,width,height,thickness,0xe6e1d5)
  const doorway=1.8,segment=(width-doorway)/2
  for(const side of [-1,1]){
   const x=cx+side*(doorway/2+segment/2)
   panel(x,height/2,cz+depth/2-thickness/2,segment,height,thickness,0xe6e1d5)
  }
  const doorHeight=Math.min(2.6,height-.3)
  panel(cx-doorway/2+.08,doorHeight/2,cz+depth/2-thickness/2,.12,doorHeight,.12,0xb89b72)
  panel(cx+doorway/2-.08,doorHeight/2,cz+depth/2-thickness/2,.12,doorHeight,.12,0xb89b72)
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#254741';ctx.fillRect(0,0,1024,128)
  ctx.fillStyle='#fff5cd';ctx.font='bold 76px sans-serif';ctx.textAlign='center'
  ctx.fillText(title,512,92,985)
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
  const sign=new T.Mesh(new T.PlaneGeometry(Math.min(6,width*.45),.75),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}))
  sign.position.set(cx,floorY+height-.55,cz-depth/2+thickness+.025);scene.add(sign)
  for(const x of [-width*.28,width*.28])for(const z of [-depth*.24,depth*.24])
   panel(cx+x,height-.14,cz+z,1.5,.08,.38,0xfff0bf)
  const bounds={x:cx,z:cz,deck,halfWidth:width/2-.42,halfDepth:depth/2-.42}
  interiors.push(bounds)
  return {place,bounds}
 }

 // The room footprints fit inside the mapped buildings; their exact plans remain estimated.
 const [libraryX,libraryZ]=centerOf('教資館'),libraryW=18,libraryD=16
 const library=room(libraryX,libraryZ,libraryW,libraryD,'閱覽活動室｜位置與尺度推估')
 library.place(libraryX,2.55,libraryZ-libraryD/2+.42,8.2,1.25,.12,0xf6f4ec)
 library.place(libraryX,1.93,libraryZ-libraryD/2+.34,1.2,.1,.08,0x73969a)
 for(const z of [-4,-1.4,1.2,3.8]){
  const x=libraryX+libraryW/2-1.25
  library.place(x,1.45,libraryZ+z,2.1,2.85,.42,0x92724f)
  for(let shelf=0;shelf<4;shelf++){
   const y=.55+shelf*.62
   library.place(x,y,libraryZ+z,2.05,.07,.46,0xd0b184)
   for(let book=0;book<7;book++)library.place(x-.86+book*.28, y+.27,libraryZ+z,.2,.43,.3,[0x778b74,0xb46950,0x547782,0xc29c54][(book+shelf)%4])
  }
 }
 for(const z of [-3.5,.6,4.7]){
  const x=libraryX-2.4
  library.place(x,.78,libraryZ+z,4.2,.14,1.45,0xc9b68f)
  for(const dx of [-1.8,1.8])for(const dz of [-.55,.55])library.place(x+dx,.37,libraryZ+z+dz,.12,.74,.12,0x6d6659)
  for(const dx of [-1.35,1.35])for(const dz of [-1.12,1.12]){
   library.place(x+dx,.48,libraryZ+z+dz,.68,.1,.68,0x607e79)
   library.place(x+dx,.92,libraryZ+z+dz+.27,.68,.78,.1,0x607e79)
  }
 }

 const [hallX,hallZ]=centerOf('四維樓'),hallW=28,hallD=20,hallFloor=3.7
 const hall=room(hallX,hallZ,hallW,hallD,'禮堂｜舞台與座席配置推估',1,hallFloor,3.3)
 const stageZ=hallZ-hallD/2+2.05
 hall.place(hallX,.28,stageZ,hallW-2.8,.56,2.8,0x80624f)
 hall.place(hallX,2.15,hallZ-hallD/2+.24,11,2.3,.16,0x27343b)
 hall.place(hallX,2.15,hallZ-hallD/2+.14,9.6,2.1,.08,0xe8e5dc)
 for(const side of [-1,1])hall.place(hallX+side*5.7,1.75,stageZ,.34,2.9,2.1,0x914c4b)
 hall.place(hallX+4.2,1.15,stageZ+.75,.72,1.7,.55,0x8d704d)
 hall.place(hallX+4.2,2.04,stageZ+.75,1.15,.12,.72,0x624b38)
 for(let row=0;row<7;row++){
  const z=hallZ-hallD/2+6.1+row*1.65,y=.28+row*.12
  hall.place(hallX,y-.12,z,24,.24,1.34,0x938b7f)
  for(let col=0;col<12;col++){
   const side=col<6?-1:1,index=col%6,x=side*(2+index*1.55)
   hall.place(hallX+x,y+.28,z+.18,.78,.16,.78,0x6b5360)
   hall.place(hallX+x,y+.72,z+.52,.78,.82,.16,0x704f58)
   for(const dx of [-.32,.32])hall.place(hallX+x+dx,y+.38,z+.18,.07,.42,.07,0x51434a)
  }
 }
 views.push(
  ['圖書館室內 · 閱覽活動室',libraryX,libraryZ,0,.04],
  ['四維樓二樓 · 禮堂舞台與座席',hallX,hallZ,0,.04,hallFloor+1.65,0,true])
 return {interiors}
}
