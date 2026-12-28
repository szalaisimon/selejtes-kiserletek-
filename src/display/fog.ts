import { Group,type Vector3 } from 'three';
import {box,oval,put,rim} from '../minigames/asztal.ts';
import {sign} from './kapu.ts';
import type { BoardState } from '../shared/palya.ts';

/** A fog a gyökere körül billeg. A kihúzott fog helyén a fogmeder marad. */
export class Tooth{
 readonly root=new Group();
 private crown=put(this.root,new Group());
 private plate=sign(true);
 private cracks=[put(this.crown,new Group()),put(this.crown,new Group())];
 constructor(){
  const enamel='#ffedbe';
  rim(this.root,'#a34549',0,.26,0,1.05,.29).rotation.x=-Math.PI/2;
  oval(this.root,'#2f1821',0,.19,0,1.02,.16,1.02);
  for(const side of [-1,1]){
   oval(this.crown,'#e1ba7d',side*.64,.7,0,.52,1.35,.72).rotation.z=side*.16;
   for(const z of [-1,1]) oval(this.crown,enamel,side*.62,2.38,z*.43,.89,1.03,.82);
  }
  box(this.crown,enamel,0,2,0,3.01,2.28,2.47,.73);
  for(let n=0;n<2;n++)for(let j=0;j<5;j++){
   const k=n?1:-1;
   box(this.cracks[n],'#522f27',k*(.12+j*.157+(j%2)*.24),2.98-j*.31,1.235,.116,.53,.098,.03).rotation.z=k*(j%2?.83:-.29);
  }
  this.plate.sprite.scale.set(3.2,1.8,1);
  this.plate.sprite.position.set(0,4,.8);
  this.crown.add(this.plate.sprite);
 }
 update(b:BoardState,t:number,time:number,p:Vector3){
  this.root.visible=true;this.root.position.copy(p);
  this.root.position.x+=2.23;this.root.position.z-=1.1;
  const hit=b.phase==='fog',fly=hit&&!b.tooth,u=Math.min(1,t/1.26);
  this.crown.visible=!!b.tooth||fly&&u<1;
  this.plate.sprite.visible=!!b.tooth;
  this.plate.draw(b.tooth,'#ffde72');
  this.cracks.forEach((g,n)=>g.visible=b.tooth<5-n);
  this.crown.position.set(fly?9*u:0,fly?15*u-7*u*u:0,fly?-5*u:0);
  this.crown.rotation.z=fly?-u*9:.06*Math.sin(time*3)+(hit?.73*Math.sin(16*t)*Math.exp(-2.2*t):0)+.07*(5-b.tooth);
  this.crown.rotation.x=fly?u*8:0;
 }
}
