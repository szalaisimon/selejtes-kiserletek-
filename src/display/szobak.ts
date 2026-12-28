import { Group, MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { box, oval, put, rim, cap } from '../minigames/asztal.ts';
import { GOAL, walkAt, type BoardState, type Organ, type Room } from '../shared/palya.ts';
import type { Shot } from '../minigames/view.ts';
import type { Seat } from './palya.ts';

const height=100, gold='#cb8740', flesh='#883947', ivory='#ecd69c';
const glow=(color:string)=>new MeshStandardMaterial({color,emissive:color,toneMapped:false});
const flame=glow('#ffda72'), spark=glow('#a7faff');
/** A szoba saját színpad. A bejárat és a kijárat a külső gombokra van kötve. */
function trail(k:number,n:number,brain:boolean){
 if(brain){
   const a=(k/(n-1))*Math.PI*1.65;
   return k===n-1?[0,1.15]:[-5.8*Math.cos(a),.3+2.35*Math.sin(a)];
 }
 return [(k-(n-1)/2)*(n>5?2.54:3.1),1.08*Math.cos(k*Math.PI)];
}
function makeRoom(organ:Organ) {
 const root=new Group(), mouth=organ==='szaj', brain=organ==='agy';
 root.position.y=height;
 const pool=brain?'#21152f':mouth?'#581e2c':'#657a22';
 box(root,pool,0,-2.14,0,66,2,64);
 const lights=[-1,1].map(side=>put(root,new PointLight('#ff8c43',48,16),side*7,3,-2));
 const flames:ReturnType<typeof oval>[]=[];
 for(const side of [-1,1]){
  for(let n=0;n<3;n++){
   const x=side*(8.4+n*.66),z=-2.9+n*.8,h=1.6+n*.53;
   cap(root,ivory,x,h/2-1,z,.23,h).rotation.x=0;
   flames.push(oval(root,ivory,x,h-.72,z,.135,.37,.135));
   flames.at(-1)!.material=flame;
  }
 }
 // Egymásba érő, nedves redők a hátsó és az oldalfalakon.
 for(let j=0;j<3;j++)for(let n=-12;n<=12;n++){
  const a=n*.16+.055*j;
  const m=oval(root,brain?['#512240','#783349','#963c55'][j]:['#360f21','#5a2430','#742837'][j],(14-j)*Math.sin(a),5-j*2.7,-(11-j)*Math.cos(a),2.6,3.8,2.1);
  m.rotation.z=Math.sin(n)*.32;
 }
 const pivot=put(root,new Group(),0,6.6,-6);
 const motes:ReturnType<typeof oval>[]=[];
 if(mouth){
   oval(root,'#b74757',0,-1.4,1,9,1.44,6);
   oval(root,'#cf6272',0,-.8,3,7.1,1,3.5);
   for(let j=-5;j<=5;j++){
    const x=j*1.95,z=-6.1+Math.abs(j)**2*.18;
    if(j)box(root,ivory,x,3.8+Math.cos(j)*.25,z,1.96,2.85,2,.64).rotation.z=j*.052;
    if(j%2)oval(root,'#a5cfcd',x+.81,1.46,z,.082,1.73,.082);
   }
   oval(pivot,flesh,0,-1.3,0,.49,2,.5);
   oval(pivot,'#ce5355',0,-3.1,0,.94,1.32,.93);
 }else if(brain){
   for(const side of [-1,1]) for(let i=0;i<8;i++){
    const x=side*(1.15+i*.79),y=1.7+.9*Math.cos(i*.5),z=-4.5;
    oval(root,'#bf6477',x,y,z,1.16,2.6,1.25).rotation.z=side*(.35+.3*Math.sin(i));
    for(let k=0;k<3;k++){
     const loop=rim(root,'#e28b88',x,y+k*.84-1,z+1,.58,.23);
     loop.rotation.y=.72*side;loop.scale.y=.74;
    }
   }
   for(let j=0;j<3;j++) rim(pivot,gold,0,0,0,1.3+j*.24,.09).rotation.y=j;
   oval(pivot,ivory,0,0,0,.48).material=spark;
 }else{
   // Félig megemésztett falat és egy gazdátlan szemüveg.
   for(const side of [-1,1])rim(root,gold,-6+side*.86,-.64,4,.85,.11).rotation.x=-.44;
   box(root,'#be894d',6,-.64,4,3,.8,2,.35).rotation.z=.34;
   oval(root,'#edc897',6,-.27,4,1,.29,.74);
 }
 for(let n=0;n<42;n++){
  const x=10*Math.sin(n*48.1),z=5*Math.cos(n*27.3);
  const m=oval(root,brain?'#6fd8e9':mouth?'#dbb8ac':'#c3d950',x,0,z,.1);
  if(brain)m.material=spark;
  motes.push(m);
 }
 const stones=Array.from({length:7},(_,i)=>{
  const tile=put(root,new Group());
  if(mouth)box(tile,ivory,0,.17,0,2.34,1.16,2.2,.48);
  else if(brain){
   oval(tile,'#994f64',0,-.13,0,1.43,.95,1.4);
   rim(tile,gold,0,.52,0,1,.12).rotation.x=-Math.PI/2;
  }else if(i%3===0){
   cap(tile,'#a54b37',0,-.24,0,1.14,1.9).rotation.x=0;
   for(const y of [.7,-.87]) rim(tile,ivory,0,y,0,1.15,.095).rotation.x=-Math.PI/2;
   cap(tile,'#9b926c',0,.66,0,1.08,.12).rotation.x=0;
  }else if(i%3===1){
   box(tile,'#b87733',0,.26,0,2.55,.88,2.22,.28);
   box(tile,'#eabb68',0,.68,0,2.19,.1,1.91,.1);
   for(let k=0;k<3;k++)oval(tile,'#775432',Math.cos(k*2)*.74,.72,Math.sin(k*2)*.72,.19,.04,.19);
  }else{
   box(tile,'#4e4540',0,.19,0,2.95,.96,1.8,.46);
   box(tile,'#8e4533',-.38,.46,0,1.84,.6,1.65,.27);
   for(let k=0;k<3;k++)box(tile,ivory,k*.31-.52,.762,0,.1,.09,1.24,.04);
  }
  rim(tile,ivory,0,.78,0,.77,.046).rotation.x=-Math.PI/2;
  return tile;
 });
 root.visible=false;
 return {root,update(n:number,t:number){
    pivot.rotation.z=mouth?Math.sin(t*2.8)*.46:t;
    if(brain){pivot.position.y=3.9+.3*Math.sin(t*2);pivot.rotation.y=t*1.7}
    for(const [i,l] of lights.entries())l.intensity=50+7*Math.sin(t*13+i);
    flames.forEach((f,i)=>f.scale.y=.34+.09*Math.sin(t*13+i));
    motes.forEach((m,i)=>{
      const u=(t*(.33+i%5*.04)+i*.73)%1;
      m.position.y=brain?-1+u*6:mouth?2.45-u*3.5:-1.19+u*.44;
      m.scale.setScalar(Math.sin(Math.PI*u)*(brain?.059:mouth?.089:.14+.08*(i%4)));
    });
    stones.forEach((tile,i)=>{
     const [x,z]=trail(i,n,brain);
     tile.visible=i<n;tile.position.set(x,.07*Math.sin(t*3+i),z);
     tile.rotation.z=Math.sin(i+t*2)*.044;
    });
 }};
}
function index(room:Room,id:number){return id===GOAL&&room.organ==='agy'?room.steps.length:room.steps.indexOf(id)}
export class Chambers{
 readonly root=new Group();
 readonly seats:Seat[]=[];
 shot:Shot|null=null;
 private rooms=new Map<Organ,ReturnType<typeof makeRoom>>();
 private symbols=[put(this.root,new Group()),put(this.root,new Group())];
 constructor(){
   const [nose,cross]=this.symbols;
   oval(nose,'#ec9779',0,.34,0,.47,.8,.42);
   for(const side of [-1,1]){
     oval(nose,'#e38667',side*.37,0,.08,.37,.31,.36);
     oval(nose,'#562d39',side*.29,-.06,.39,.148,.11,.08);
   }
   for(const a of [0,Math.PI/2])box(cross,ivory,0,0,0,1.49,.53,.42,.09).rotation.z=a;
   rim(cross,'#972b33',0,0,0,.96,.15);
 }
 private doors=Array.from({length:3},()=>{
  const door=put(this.root,new Group());
  oval(door,'#240f1a',0,0,0,1.12,.21,1.12);
  for(let j=0;j<2;j++)rim(door,j?gold:flesh,0,.2+j*.08,0,1.05+j*.25,j?.115:.23).rotation.x=-Math.PI/2;
  return door;
 });
 update(b:BoardState,t:number,time:number,seats:Seat[],spot:(id:number)=>Vector3){
  this.shot=null;
  for(const r of this.rooms.values())r.root.visible=false;
  this.doors.forEach((d,i)=>{
   const room=b.plan.rooms[i];d.visible=!!room;
   if(room)d.position.copy(spot(room.entry)).y+=.19;
   d.scale.setScalar(1+.048*Math.sin(4*time));
  });
  this.symbols.forEach((v,n)=>{
   const id=n?b.plan.surgery:b.plan.sneeze;
   v.visible=id>=0;
   if(v.visible){v.position.copy(spot(id)).y+=1.4+.22*Math.sin(time*3);v.rotation.set(-.65,.3*Math.sin(time*2),0)}
  });
  const i=b.turn;if(i===null)return;
  const p=b.paths[i],a=p.length?walkAt(t,p.length-1):0,k=Math.floor(a),f=a-k;
  const id=p[k]??b.at[i],next=p[k+1]??id;
  const room=b.plan.rooms.find(r=>index(r,f<.5?id:next)>=0);
  if(!room)return;
  if(!this.rooms.has(room.organ)){
    const r=makeRoom(room.organ);this.rooms.set(room.organ,r);this.root.add(r.root);
  }
  const r=this.rooms.get(room.organ)!,n=room.steps.length+Number(room.organ==='agy');
  r.root.visible=true;r.update(n,time);
  const pos=(id:number)=>index(room,id)<0&&room.exit===id?n:index(room,id);
  const x=pos(id),y=pos(next),j=x+(y-x)*f;
  const zoom=x<0||x>=n?1-f:y<0||y>=n?f:0;
  if(room.steps.includes(b.plan.sneeze)){
   const [x,z]=trail(index(room,b.plan.sneeze),n,false);
   this.symbols[0].position.set(x,height+1.6,z-1.24);
  }
  for(const [slot,s] of seats.entries()){
    const m=slot===i?j:index(room,b.at[slot]);
    const v=this.seats[slot]={...s};
    v.shown=s.shown&&(slot===i||m>=0);
    const [x1,z1]=trail(Math.floor(m),n,room.organ==='agy'),[x2,z2]=trail(Math.ceil(m),n,room.organ==='agy'),u=m-Math.floor(m);
    v.x=x1+(x2-x1)*u;v.z=z1+(z2-z1)*u;
    v.y=height+.81+.07*Math.sin(time*3+m);
    if(slot===i){v.y+=Math.sin(Math.PI*f)*1.5;v.scale*=1-zoom*1.6;v.angle=Math.sin(f*Math.PI)*Math.sign(y-x)}
    if(b.at[slot]===GOAL&&f===0)v.clip='Win';
  }
  this.shot={x:this.seats[i].x*.39,y:height+1.24,z:0,pitch:29,width:23-zoom*15,height:14.8-zoom*9,fov:32};
 }
}
