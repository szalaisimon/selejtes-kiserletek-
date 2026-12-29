import { FORKS, GOAL, PART_ACC, PARTS, type BoardState, type PhoneButton, type Stat } from './palya.ts';
import { findMode } from './modes.ts';

/** Minden mondat a pályán, egy helyen. A nevek mindig ragozatlanul állnak, mert bármi lehet a név. */
type Name = (slot: number) => string;
const list = (who: readonly string[]) => (who.length < 2 ? who.join('') : `${who.slice(0, -1).join(', ')} és ${who[who.length - 1]}`);

/** Ezért nem annyi élettel indul valaki a döntőben, amennyit gyűjtött. */
const CLOSE = 'Hogy szoros legyen, a döntőben senki sem indul hatnál több élettel, és kettőnél nagyobb hátránnyal sem.';

export const RULES = [
  { title: 'IRÁNY AZ AGY!', text: 'Minden minijáték után kockával dobtok, és annyit léptek az agy felé, amennyit dobtatok. Ha valaki odaér, a kör végén jön a döntő, amely eldönti, ki nyeri az egész játékot.' },
  { title: 'SORBAN DOBTOK', text: 'Aki jobb helyen végez a minijátékban, előbb dobhat, és jutalmat is kap érte, mert az elsőnek egy testrész, a másodiknak két, a harmadiknak egy plusz lépés jár.' },
  { title: 'LEGYETEK ELSŐK A KAPUKNÁL!', text: 'Aki elsőként ér egy kapuhoz, egy plusz életet kap a döntőre, az agyért pedig az első kettőt. Ezért érdemes nagyot dobni, mert a többieknek a kapu már semmit sem ad.' },
  { title: 'GYŰJTSETEK TESTRÉSZEKET!', text: 'Testrészt akkor kaptok, ha kék mezőn álltok meg, vagy áthaladtok a tenyéren. Érdemes gyűjteni, mert minden testrész egy plusz életet ad a döntőre. ' + CLOSE },
];

const extra = FORKS.map(f => f.armEnd - f.arm - (f.shortEnd - f.short));
const award = (b: BoardState, i: number, name: Name) => {
  const parts = b.gains.filter(g => g.to === i).map(g => PART_ACC[g.part]);
  return parts.length ? `${name(i)} ${list(parts)} kapott.` : 'Már minden testrésze megvan, ezért most nem kap újat.';
};

export const blocked = (b:BoardState,i:number) => b.at[i]===b.plan.tooth&&b.tooth>0;
const toothHint=(n:number)=>'Dobj legalább '+n+({3:'-at!',4:'-et!',5:'-öt!'}[n]??'!');

/** A szobaesemény két mondata: amíg készül, és ami lett belőle. */
export function eventText(b: BoardState, name: Name): { before: { title: string; text: string }; after: { title: string; text: string } } {
  const e = b.event!, who = name(e.slot), other = e.other === null ? '' : name(e.other);
  const steps = Math.abs(b.plan.left[e.from] - b.plan.left[e.to]), far = `${['', 'egy', 'két', 'három'][steps] ?? steps} mezővel ${b.plan.left[e.to] < b.plan.left[e.from] ? 'előrébb' : 'hátrébb'}`;
  const before = {
    gyomor: { title: 'KOROG A GYOMOR…', text: 'Valami nagyon készülődik odalent.' },
    szaj: { title: 'JÖN A NYELV…', text: 'A Páciens kóstolna valamit.' },
    agy: { title: 'GONDOLKODIK…', text: 'A Páciensnek eszébe jutott valami.' },
  }[e.organ];
  const after = {
    boff: { title: 'BÖFF!', text: `${who} ${far} pottyant le.` },
    ragaszt: { title: 'ÖSSZENYALTA ŐKET!', text: `${who} és ${other} egy mezőre ragadt.` },
    izlik: { title: 'EZ ÍZLETT NEKI!', text: `${who} egy mezővel beljebb került.` },
    kopi: { title: 'PFUJ, KIKÖPTE!', text: `${who} egy mezővel hátrébb repült.` },
    csere: { title: 'ROSSZ GONDOLAT!', text: `Helyet cserélt ${who} és ${other}.` },
    otlet: { title: 'JÓ ÖTLET!', text: `${who} egy mezővel előrébb került.` },
    felejt: { title: 'ELFELEJTETTE!', text: `${who} egy mezőt visszalép, mert elfelejtette, miért jött.` },
  }[e.kind];
  return { before, after };
}

export function screenText(b: BoardState, name: Name): { title: string; text: string } {
  const i = b.turn!, who = b.turn === null ? '' : name(i);
  switch (b.phase) {
    case 'szabaly': return RULES[b.page];
    case 'helyezes': return { title: 'DOBÁSI SORREND', text: 'A minijáték helyezése szerint dobtok, a győztes pedig testrészt, a második két, a harmadik egy plusz lépést kap.' };
    case 'tusszentes':return {title:'HAPCI!',text:who+' három mezőt repül vissza.'};
    case 'esemeny': return eventText(b, name).after;
    case 'mutet':{
      const g=b.gains.find(g=>g.from!==null);
      return {title:'MŰTÉT',text:g?name(g.from!)+' elveszít egy '+PART_ACC[g.part]+'. Megkapja '+name(g.to!)+'!':'Nincs átültethető testrész.'};
    }
    case 'fog': return b.tooth ? {title:'MÉG TART!',text:'Már csak '+b.tooth+' kell. A következőnek könnyebb lesz.'} : {title:'KINT VAN!',text:who+' kitörte a fogat. Szabad az út!'};
    case 'dobas': if(blocked(b,i)) return {title:'FOGHÚZÁS',text:toothHint(b.tooth)}; return { title: b.dice[i] ? 'DOBÁS' : 'TE JÖSSZ!', text: b.dice[i] ? '' : 'Nyomd meg a DOBJ! gombot a telefonodon, és a bábud magától lép annyit, amennyit dobtál.' };
    case 'ut': return { title: 'VÁLASZÚT', text: b.ready[i] ? (b.route[i][b.fork[i]!] ? 'Irány a tenyér!' : 'Irány az agy!') : `A sárga úton hamarabb érsz az agyhoz, a kék viszont ${extra[b.fork[i]!]} mezővel hosszabb, de a tenyéren testrészt kapsz.` };
    case 'lepes': return { title: 'LÉPÉS', text: '' };
    case 'szedes':
      if (b.at[i] === GOAL) return { title: b.wakers[0] === i ? 'ELSŐ AZ AGYNÁL!' : 'CÉLBA ÉRT!', text: `${who} ${b.wakers[0] === i ? 'elsőként érte el az agyat, ezért két' : 'elérte az agyat, ezért egy'} plusz életet kap a döntőre.${b.opened.length ? ` A kapuért is jár neki ${b.opened.length > 1 ? 'két' : 'egy'} élet.` : ''}` };
      if (b.opened.length) return { title: 'ELSŐ A KAPUNÁL!', text: `${who} ért ide elsőként, ezért ${b.opened.length > 1 ? 'két' : 'egy'} plusz életet kap a döntőre.${b.gains.length ? ' ' + award(b,i,name) : ''}` };
      return { title: b.palmed.length ? 'TENYÉR' : 'TESTRÉSZ', text: award(b,i,name) };
    case 'valasztas': return { title: 'FELZÁRKÓZÁS', text: `${name(b.chooser!)} lemaradt a többiektől, ezért most választhat játékot.` };
    case 'sorsolas': return { title: b.finalDraw?'DÖNTŐPÁLYA':b.chooser === null ? 'SORSOLÁS' : 'KIVÁLASZTVA', text: 'Nézd a kijelzőt!' };
    case 'csata': return { title: 'A NAGY CSATA!', text: 'Két csapat, három felvonás. Nézd a kijelzőt!' };
    case 'kijarat':return {title:'MEGMOZDULT!',text:'Ezt most ki nyomta meg?'};
    case 'agy': return { title: 'JÖN A DÖNTŐ!', text: (b.wakers.length ? `${name(b.wakers[0])} ért elsőként az agyhoz, ezért két plusz életet kap.${b.wakers.length > 1 ? ` ${list(b.wakers.slice(1).map(name))} később ért oda, ezért ${b.wakers.length > 2 ? 'egy-egy' : 'egy'} plusz életet kap.` : ''}` : 'Lejátszottátok az utolsó kört, ezért a döntő akkor is elindul, ha senki sem érte el az agyat.') + ' ' + CLOSE };
  }
}

/** Amíg a pálya válaszra vár, a felirat annak szól, aki dönt: a gép nem nyom gombot, a leszakadt játékost pedig nem várjuk örökké. */
export function waitText(b: BoardState, who: { human: boolean; online: boolean }): { title: string; text: string } | null {
  const i = b.turn;
  if (i === null || (b.phase === 'dobas' ? b.dice[i] : b.phase !== 'ut' || b.ready[i])) return null;
  if (b.phase==='dobas'&&blocked(b,i))return null;
  if (!who.human) return b.phase === 'dobas' ? { title: 'GÉP DOB', text: 'Magától dob és lép, nektek most nincs dolgotok.' } : { title: 'VÁLASZÚT', text: 'A gép most dönti el, melyik úton megy tovább.' };
  return who.online ? null : { title: 'TELEFONRA VÁRUNK', text: 'Megszakadt a kapcsolat, ezért nyisd meg újra a játékot a telefonodon, különben hamarosan a gép dönt helyetted.' };
}
/** Lépés közben fogy a szám, hogy a képernyő túloldaláról is látszódjon, mennyi van még hátra. */
export const stepText = (steps: number, done: number): string => (done >= steps ? 'MEGÉRKEZETT!' : done ? `MÉG ${steps - done} LÉPÉS` : `${steps} LÉPÉS`);

/** A várakozó telefonokon nincs megnyomható gomb. */
export function phoneText(b: BoardState, slot: number, asked: boolean, name: Name): { title: string; text: string; buttons: PhoneButton[]; fast: boolean } {
  const say = (title: string, text: string, buttons: PhoneButton[] = []) => ({ title, text, buttons, fast: false });
  if (!b.playing[slot]) return say('NÉZD A KIJELZŐT!', 'Ez a kör már elindult, ezért a következőben szállsz be.');
  const i = b.turn, bonus = b.bonus[slot], index = b.order.indexOf(slot);
  const next = i !== null && b.order.indexOf(i) + 1 === index;
  if (b.phase === 'szabaly') return asked ? say('NÉZD A KIJELZŐT!', 'Olvasd el a szabályt a nagy képernyőn, és nyomd meg a gombot, ha érted.', [{ label: 'ÉRTEM!' }]) : say('RENDBEN!', 'Megvárjuk, amíg a többiek is elolvassák.');
  if (b.phase === 'helyezes') {
    const reward = bonus ? `A helyezésedért ${bonus === 2 ? 'két' : 'egy'} plusz lépést kapsz.` : b.gains.some(g => g.to === slot) ? 'Kaptál egy testrészt!' : '';
    return say(`${b.place[slot]}. HELY`, [reward, index === 0 ? 'Te dobsz először.' : `A dobási sorrendben a ${index+1}. vagy.`].filter(Boolean).join(' '));
  }
  if (b.phase === 'agy') return say(b.wakers.includes(slot) ? 'FELÉBRESZTETTED!' : 'JÖN A DÖNTŐ!', `${b.start[slot]} élettel indulsz, és az nyer, aki utoljára marad talpon.${b.start[slot] === b.lives[slot] ? '' : ` Gyűjtöttél ${b.lives[slot]} életet, de a szoros döntőért ${b.start[slot] < b.lives[slot] ? 'hat a legtöbb' : 'a lemaradók felzárkóznak'}.`}`);
  if (b.phase==='fog'||b.phase==='tusszentes'||b.phase==='esemeny'||b.phase==='mutet') {const m=screenText(b,name);return say(m.title,m.text)}
  if(i===slot&&b.phase==='lepes'&&blocked(b,slot))return say('MEGFOGOTT!', 'Itt meg kell állnod. A következő körben '+toothHint(b.tooth).toLocaleLowerCase('hu'));
  if(asked&&b.phase==='dobas'&&blocked(b,slot))return say('FOGHÚZÁS',toothHint(b.tooth)+' Csak a kocka számít.',[{label:'DOBJ!'}]);
  if (asked && b.phase === 'dobas') return say('TE JÖSSZ!', bonus ? `Dobj a kockával, és a helyezésedért még ${bonus === 2 ? 'két' : 'egy'} lépést kapsz hozzá.` : 'Dobj a kockával, és a bábud magától lép annyit, amennyit dobtál.', [{ label: 'DOBJ!' }]);
  if (asked && b.phase === 'ut') return say('MERRE MÉSZ?', 'Válassz, hogy sietsz az agyhoz, vagy kerülsz egyet egy testrészért.', [
    { label: 'KÉK · HOSSZÚ ÚT', sub: `${extra[b.fork[slot]!]} mezővel hosszabb, de ${b.parts[slot].length === PARTS.length ? 'már minden testrészed megvan' : 'testrészt kapsz a tenyéren'}.` },
    { label: 'SÁRGA · RÖVID ÚT', sub: 'Hamarabb érsz az agyhoz, de a tenyér kimarad.' }]);
  if (asked) return say('TE VÁLASZTHATSZ!', 'Lemaradtál a többiektől, ezért te döntöd el, melyik játék jöjjön.', b.offer.map(game));
  const msg = screenText(b, name);
  if (i === null || b.phase === 'szedes' || b.phase === 'ut' && i === slot) return say(msg.title, msg.text);
  if (i !== slot) return say(next ? 'TE LESZEL A KÖVETKEZŐ!' : 'NÉZD A KIJELZŐT!', `${name(i)} ${b.phase === 'ut' ? 'utat választ' : b.phase === 'lepes' ? 'lép' : 'dob'}.`);
  return b.phase === 'dobas' ? say('GURUL A KOCKA!', 'Nézd a kijelzőt!') : say(`${b.paths[i].length - 1} LÉPÉS`, 'A bábud magától lép, neked most nincs dolgod.');
}
const game = (id: string): PhoneButton => ({ label: (findMode(id)?.name ?? id).toLocaleUpperCase('hu'), game: id });

/** Hányszor, magyar ragozással: 2-szer, 3-szor, 5-ször. */
export const szor = (n: number) => `${n}-${n % 10 === 5 ? 'ször' : [3, 6, 8].includes(n % 10) || (n % 10 === 0 && [20, 30, 60, 80].includes(n % 100)) ? 'szor' : 'szer'}`;
/** Miért jár díj: elnevezés, a szám kiírása, és ennyi kell hozzá legalább. Fontossági sorrendben. */
const AWARDS: { stat: Stat | 'parts'; title: string; text: (n: number) => string; min: number }[] = [
  { stat: 'wins', title: 'Játékmester', text: (n) => `${n} játékot nyert`, min: 2 },
  { stat: 'parts', title: 'Gyűjtő', text: (n) => `${n} testrésze lett`, min: 3 },
  { stat: 'close', title: 'Hajszálon múlt', text: (n) => `${szor(n)} úszta meg`, min: 2 },
  { stat: 'flat', title: 'Palacsinta', text: (n) => `${szor(n)} lapult ki`, min: 2 },
  { stat: 'shoves', title: 'Lökdösődő', text: (n) => `${szor(n)} lökött`, min: 3 },
  { stat: 'trails', title: 'Csíkvadász', text: (n) => `${n} áldozata volt`, min: 1 },
  { stat: 'eyes', title: 'Szemfaló', text: (n) => `${n} szemet nyelt le`, min: 2 },
  { stat: 'farts', title: 'Hangos has', text: (n) => `${szor(n)} bukott le`, min: 2 },
  { stat: 'booms', title: 'Kormos', text: (n) => `${szor(n)} robbant`, min: 1 },
  { stat: 'acid', title: 'Savfürdős', text: (n) => `${szor(n)} ért savhoz`, min: 1 },
  { stat: 'foam', title: 'Habfürdős', text: (n) => `${szor(n)} öntötte túl`, min: 1 },
  { stat: 'drops', title: 'Ejtőernyős', text: (n) => `${szor(n)} esett ki`, min: 2 },
  { stat: 'sixes', title: 'Kockakirály', text: (n) => `${n} hatost dobott`, min: 2 },
  { stat: 'seconds', title: 'Örök második', text: (n) => `${szor(n)} lett második`, min: 2 },
  { stat: 'lasts', title: 'Bátor vesztes', text: (n) => `${szor(n)} lett utolsó`, min: 2 },
];
/** Akinek más nem jutott: mindenkinek más elnevezés, sorban. */
const REST = ['Strapabíró', 'Túlélő', 'Csendes hős', 'Kísérleti alany', 'Biztos pont', 'Hű társ'];
/**
 * Díjak a végeredményhez, a meccs számaiból: mindenki pontosan egyet kap, és nincs két egyforma.
 * Előbb az kap, aki valamiben egyedül első volt. A többiek a saját legnagyobb számukért kapnak, amíg van szabad díj, végül a megtett útjukért.
 */
export function awards(b: BoardState): { slot: number; title: string; text: string }[] {
  const who = b.playing.flatMap((p, i) => (p ? [i] : [])), value = (i: number, n: number) => { const { stat } = AWARDS[n]; return stat === 'parts' ? b.parts[i].length : b.stats[i][stat]; };
  const got = new Map<number, number>(), used = new Set<number>(), give = (slot: number, n: number) => { got.set(slot, n); used.add(n); };
  AWARDS.forEach(({ min }, n) => {
    const most = Math.max(0, ...who.map((i) => value(i, n))), top = who.filter((i) => value(i, n) === most);
    if (most >= min && top.length === 1 && !got.has(top[0])) give(top[0], n);
  });
  for (const slot of who) {
    if (got.has(slot)) continue;
    const mine = AWARDS.map((_, n) => n).filter((n) => !used.has(n) && AWARDS[n].stat !== 'wins' && value(slot, n) > 0).sort((p, q) => value(slot, q) - value(slot, p))[0];
    if (mine !== undefined) give(slot, mine);
  }
  let rest = 0;
  return who.map((slot) => {
    const n = got.get(slot);
    return n === undefined ? { slot, title: REST[rest++ % REST.length], text: `${b.plan.left[b.plan.start] - b.plan.left[b.at[slot]]} mezőt tett meg` } : { slot, title: AWARDS[n].title, text: AWARDS[n].text(value(slot, n)) };
  });
}
