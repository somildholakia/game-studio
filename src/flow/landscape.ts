import type {Project,Vec3} from '../core/project'
import {patrolPosition} from '../runtime/patrol'
import type {GameState} from '../runtime/simulation'
import {worlds,type Flow} from './model'

// Perspective projection for the small course vocabulary. Uses the runtime's world units.
export function draw(canvas:HTMLCanvasElement,project:Project,state:GameState,theme:Flow['world'],stride:number){
 const c=canvas.getContext('2d')!
 const d=Math.min(window.devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
 }
 c.setTransform(d,0,0,d,0,0)
 const [sky,haze,grass,path,leaf]=worlds[theme]
 const gradient=c.createLinearGradient(0,0,0,h*.62)
 gradient.addColorStop(0,sky);gradient.addColorStop(.56,haze);gradient.addColorStop(1,sky)
 c.fillStyle=gradient;c.fillRect(0,0,w,h)
 type Point=[number,number]
 function poly(fill:string,...points:Point[]){
  c.fillStyle=fill;c.beginPath()
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
  c.closePath();c.fill()
 }
 function oval(x:number,y:number,a:number,b:number,color:string){
  c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fillStyle=color;c.fill()
 }
 const size=Math.min(w,h)
 oval(w*.7,h*.15,size*.115,size*.115,'#fff8d5')
 for(const [x,y] of [[.16,.13],[.52,.085],[.89,.18]]){
  for(const i of [-1,0,1])oval(w*x+size*i*.052,h*y-size*(i?0:.012),size*.052,size*(i?.016:.029),'#fffdf0b8')
 }
 for(let layer=0;layer<2;layer++)for(let i=-1;i<8;i++){
  const x=w*(i*.18+.08*layer),y=h*(.145+.08*layer+.083*Math.sin(i*34+layer)),color=layer?'#92708d55':'#c27f8166'
  poly(color,[x-w*.2,h*.41],[x,y],[x+w*.22,h*.41])
  poly('#fff1de50',[x,y],[x+w*.07,y+h*.115],[x+w*.02,y+h*.093],[x-w*.032,y+h*.12],[x-w*.08,y+h*.106])
 }
 const [px,py,pz]=state.position
 const cameraX=px*.78,focus=Math.min(w*.93,h*1.2),base=h*.245,eye=(h*.78-base)*6.4/focus
 function projectPoint(x:number,y:number,z:number):Point{
  const k=focus/Math.max(.35,z-pz+6.4)
  return [w/2+(x-cameraX)*k,base+(eye-y)*k]
 }
 function cuboid(x:number,y:number,z:number,a:number,b:number,t:number,color:string){
  const point=(i:number,j:number,l:number)=>projectPoint(x+i*a,y+j*b,z+l*t)
  const side=x<cameraX?1:-1
  for(const fill of [color,'#39174148'])poly(fill,point(-1,-1,-1),point(1,-1,-1),point(1,1,-1),point(-1,1,-1))
  if(Math.abs(x-cameraX)>a)for(const fill of [color,'#36132866'])poly(fill,point(side,-1,-1),point(side,-1,1),point(side,1,1),point(side,1,-1))
  if(y+b<eye)poly(color,point(-1,1,1),point(1,1,1),point(1,1,-1),point(-1,1,-1))
 }
 const at=(e:Project['entities'][number]):Vec3=>e.role==='player'?state.position:state.bodies.get(e.id)?.position??(e.patrol?patrolPosition(e.position,e.patrol,state.elapsed):e.position)
 const visible=project.entities.filter(e=>!e.name.startsWith('Scenery ·')&&e.role!=='trigger'&&!state.collected.has(e.id)&&!state.openGates.has(e.id))
 for(const e of visible.filter(e=>e.kind==='ground')){
  const a=e.position[2]-6*e.scale[2],b=e.position[2]+6*e.scale[2]
  if(b<pz-6||a>pz+70)continue
  const stripe=(left:number,right:number,near:number,far:number,color:string)=>poly(color,projectPoint(left,0,near),projectPoint(left,0,far),projectPoint(right,0,far),projectPoint(right,0,near))
  stripe(-4.8,4.8,a,b,grass);stripe(-2.93,2.93,a,b,path)
  if(a>pz-6)poly('#935546',projectPoint(-4.8,0,a),projectPoint(4.8,0,a),projectPoint(4.8,-.68,a),projectPoint(-4.8,-.68,a))
  for(let z=Math.max(Math.ceil(a),Math.ceil(pz-5));z<b&&z<pz+50;z++){
   for(const side of [-1,1]){
    const x=side*(1.8+.64*Math.sin(z*side*31))
    stripe(x,x+.18,z,Math.min(z+.1,b),'#b66c4838')
    stripe(side*2.81,side*2.9,z,Math.min(z+.68,b),'#fff2b9')
   }
  }
 }
 const scene=visible.filter(e=>e.kind!=='ground'&&e.name!=='Trail').sort((a,b)=>at(b)[2]-at(a)[2])
 for(const e of scene){
  const [x,y,z]=at(e),[sx,sy,sz]=e.scale
  if(z<pz-4||z>pz+55)continue
  const k=focus/(z-pz+6.4),[u,v]=projectPoint(x,y,z),[,floor]=projectPoint(x,0,z)
  if(e.name!=='Crown'&&e.kind!=='box'||e.name==='Trunk')oval(u,floor,k*.55,k*.13,'#59273738')
  c.save();c.translate(u,v);c.scale(k,k)
  if(e.role==='collectible'){
   c.translate(0,.06*Math.sin(state.elapsed*3+z))
   oval(0,0,.48,.48,'#fff49155')
   poly('#e76712',[0,-.46],[.36,-.07],[0,.47],[-.36,-.07])
   poly('#ffda38',[0,-.46],[.36,-.07],[0,.1],[-.36,-.07])
   poly('#fffbd5',[0,-.46],[-.1,-.04],[-.36,-.07])
   poly('#ffab15',[-.36,-.07],[0,.1],[0,.47])
  }else if(e.name==='Bonus ring'){
   c.lineWidth=.23;c.strokeStyle='#d86918';c.beginPath();c.arc(0,0,.86,0,Math.PI*2);c.stroke()
   c.lineWidth=.14;c.strokeStyle='#ffe670';c.stroke()
   poly('#fff5aa',[0,-.41],[.1,-.1],[.38,0],[.1,.1],[0,.42],[-.1,.1],[-.38,0],[-.1,-.1])
  }else if(e.role==='goal'){
   c.lineWidth=.39;c.strokeStyle='#157763';c.beginPath();c.arc(0,0,1,0,Math.PI*2);c.stroke()
   c.lineWidth=.17;c.strokeStyle='#87ffcf';c.stroke()
  }else if(e.name==='Crown'){
   oval(0,0,.87,1.07,e.color);oval(.12,.23,.78,.86,'#3e294526')
   oval(-.28,-.46,.45,.42,'#ffffc332')
   for(const s of [-1,1])oval(.46*s,.23*s,.116,.116,e.color===leaf?'#ffc16d':'#ffe593')
  }else if(e.role==='hazard'&&e.kind==='sphere'){
   oval(0,0,.55,.54,e.color);oval(0,.04,.46,.27,'#491f39')
   for(const s of [-1,1])oval(.18*s,.04,.07,.11,'#fff7a4')
  }else if(e.role==='player'){
   const swing=state.grounded?.11*Math.sin(stride):.12
   for(const s of [-1,1]){
    oval(s*.16,.61+s*swing,.135,.18,'#432c40')
    oval(s*.32,.19-s*swing,.115,.23,'#ee854a')
   }
   oval(0,.23,.34,.4,'#23475e')
   oval(0,-.29,.47,.44,'#e16932')
   for(const s of [-1,1])poly('#c8522b',[s*.43,-.33],[s*.42,-.87],[s*.08,-.6])
   oval(-.05,-.36,.4,.31,'#fb9245')
   c.fillStyle='#f4cd66';c.fillRect(-.32,-.045,.64,.115)
   c.fillStyle='#9a4529';c.fillRect(-.22,.09,.44,.39)
   c.fillStyle='#e69247';c.fillRect(-.22,.09,.44,.17)
   oval(0,.25,.042,.04,'#ffe38d')
  }else{
   c.restore()
   if(e.gate&&z<pz)continue
   cuboid(x,y,z,sx*.75,sy*.75,sz*.75,e.color)
   if(e.name==='Ferry'||e.name==='Lava'||e.name==='Switch pad'){
    const a=sx*.75,t=sz*.75,top=y+sy*.75+.001
    const fill=e.name==='Lava'?'#ffcb29':e.name==='Ferry'?'#9fe5cd':'#ffed95'
    for(let i=-2;i<=2;i++){
     const l=x+i*a*.37,r=l+.09
     poly(fill,projectPoint(l,top,z-t),projectPoint(r,top,z-t),projectPoint(r,top,z+t),projectPoint(l,top,z+t))
    }
   }
   if(e.gate){
    c.fillStyle='white';c.font='bold '+Math.max(9,k*.38)+'px system-ui';c.textAlign='center'
    c.fillText(e.name==='Switch door'?'Step on the gold pad':'◆ '+e.gate.value,u,v)
   }
   continue
  }
  c.restore()
 }
}
