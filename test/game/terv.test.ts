import {test} from 'node:test';
import assert from 'node:assert/strict';
import {course} from '../../src/game/terv.ts';
import {Rng} from '../../src/game/rng.ts';
import {backward,forward,GOAL,type Route} from '../../src/shared/palya.ts';
import {Match} from '../../src/server/match.ts';
import {MODES} from '../../src/shared/modes.ts';

test('Három játék elég egyetlen témából is, a régi beállítás visszatölthető',()=>{
 const m=new Match(11);
 assert.equal(m.options.length,'kozepes');
 for(const short of [true,false]){
  assert.ok(m.setOptions({bots:2,short,skill:1}));
  assert.equal(m.options.length,short?'rovid':'hosszu');
 }
 const only=MODES.filter(x=>x.family==='ugyesseg').slice(0,3);
 const excluded=MODES.filter(x=>!only.includes(x)).map(x=>x.id);
 assert.ok(!m.setOptions({...m.options,excluded:[...excluded,only[0].id]}));
 assert.ok(m.setOptions({...m.options,excluded}));
 m.pick(only[0].id);m.toLobby();
 Object.assign(m,{lastFamily:only[0].family,lastGame:only[0].id});
 m.start();for(let i=0;i<4;i++)m.step(17,[]);
 const {offer}=m.info().board!;
 assert.ok(offer.length&&offer.every(x=>only.slice(1).some(y=>y.id===x)));
});
test('Minden út átvezet a szobákon, visszafelé is pontos a távolság',()=>{
 for(const [j,l] of (['rovid','kozepes','hosszu'] as const).entries())for(let seed=0;seed<25;seed++){
  const p=course(new Rng(seed),l);
  assert.equal(p.rooms.length,j+1);assert.equal(p.rooms.at(-1)?.organ,'agy');
  for(const a of [true,false])for(const b of [true,false]){
   const way:Route=[a,b],seen=new Set<number>();let v=p.start;
   while(v!==GOAL){
    assert.ok(!seen.has(v));seen.add(v);
    const next=forward(p,v,way)!;
    assert.equal(backward(p,next,way),v);
    if(!a&&!b)assert.equal(p.left[next]+1,p.left[v]);
    v=next;
   }
   for(const room of p.rooms)assert.ok(room.steps.every(id=>seen.has(id)));
  }
 }
});
