import { ROUND } from '../minigames/gumikar/state.ts';
import type { Modifiers } from '../game/actor.ts';
import type { ArenaId } from '../game/arenas.ts';
import type { ElementKind } from '../game/elements.ts';
import type { RulesId } from '../minigames/index.ts';
import { ETELEK, ETEL_NEV, FOGAS, type Etel } from './etelek.ts';
import type { Action } from './protocol.ts';

/** Amit egy játék a telefontól kér. Csak ez jelenik meg rajta. */
export type Gesture = 'futas' | 'sav' | 'szog' | 'sikalas' | 'vagas';
export interface Controls { /** Csatában: melyik csapatban játszik, 0 fekete, 1 fehér. */ zaszlo?: 0 | 1; gesture?: Gesture; stick: boolean; arrows?: boolean; /** A kieső szavaz, vagy ha szöveg, akkor ezt a feladatot látja a gombjai fölött. */ vote?: boolean | string; buttons: { action: Action; label: string; /** Ezt választotta: a gomb a saját telefonján kijelölve marad. */ on?: boolean; /** Az étel rajza a felirat fölött. */ etel?: Etel }[]; talca?: Talca }
/** Amit sorban beadott, a gombok fölött. A `hely` ennyi ételt kér, a `jo` a már felfedettekről mondja meg, eltalálta-e. Csak `nyitva` fogad választ. */
export interface Talca { sor: Etel[]; hely: number; nyitva: boolean; jo: boolean[] }

/** Kemény felső határ. Alapból legfeljebb 2 legyen: a játékos a kijelzőt nézi, nem a telefont. */
export const MAX_MECHANICS = 3;
/** A négy vagy öt válaszgomb együtt egyetlen kérdés, ezért egynek számít. */
export const mechanics = (c: Controls) => c.gesture ? 1 : (c.stick ? 1 : 0) + (c.buttons.some((b) => b.action === 'v1') ? 1 : c.buttons.length);

export interface ElementSpec {
  kind: ElementKind; x: number; z: number;
  /** Nézési irány (ventilátor). */
  angle?: number;
  /** Végpont (fűrész). */
  to?: { x: number; z: number };
  /** Időeltolás mp-ben (gőz), hogy ne egyszerre működjenek. */
  delay?: number;
}
/** `lelokes`: a lelökő kap pontot. `tuleles`: tíz pontról indul, minden esés egy pontba kerül. `ugras`: minden átugrott kar egy pont. `sajat`: a minijáték osztja. */
export type ScoreRule = 'lelokes' | 'tuleles' | 'ugras' | 'sajat';
/** Hasonló élményű játékok csoportja. Egymás után sosem jön kettő ugyanabból. */
export const FAMILIES = ['idegek', 'ugyesseg', 'menekules', 'bloff', 'lokes', 'memoria', 'ritmus', 'szemmertek'] as const;
export type Family = (typeof FAMILIES)[number];

export interface Mode {
  id: string; name: string;
  /** A kivett játékoknak nincs. */
  family?: Family;
  /** Egyetlen ige, ezt látják nagyban. */
  verb: string;
  /** Egy rövid mondat az ige alatt. */
  hint: string;
  /** Pontosan két összetett mondat a próba előtt: mit csinálj a telefonon és miért, aztán miből lesz pont. Olyannak szól, aki most látja először. A gombot a feliratával nevezi meg. */
  leiras: string;
  /** `null`: saját színpad. A pályafizika ilyenkor nem fut, a figurákat a játék szabályai mozgatják. */
  arena: ArenaId | null;
  controls: Controls;
  score: ScoreRule;
  items: number;
  sweeper?: boolean;
  /** Padló tapadása: 1 = normál, kisebb = csúszik. */
  grip?: number;
  /** Mozgás ezen a pályán. Kisebb pályán lassabb, különben az első lökésnél vége. */
  mods?: Partial<Modifiers>;
  elements?: ElementSpec[];
  /** Saját szabályok (`src/minigames`). */
  rules?: RulesId;
  /** Játékidő mp-ben. Saját szabálynál ez a felső határ. */
  seconds: number;
  /** Ne látszódjon az óra, mert mást jelentene, vagy elárulna valamit. */
  hideClock?: boolean;
}

const DASH = { action: 'dash', label: 'LÖKÉS' } as const;
const GRAB = { action: 'grab', label: 'DOBÁS' } as const;
const JUMP = { action: 'jump', label: 'UGRÁS' } as const;
const HOLD = { action: 'hold', label: 'TARTSD!' } as const;

export const SIDES: Controls = { stick: false, arrows: true, buttons: [{ action: 'left', label: 'BAL' }, { action: 'right', label: 'JOBB' }] };
export const MODES: readonly Mode[] = [
  { id: 'pres', name: 'Prés', family: 'idegek', verb: 'KI AZ UTOLSÓ?', hint: 'Ugorj ki a prés alól. Minél később, annál több pont.',
    leiras: 'Ugorj ki a KI! gombbal az ereszkedő prés alól, mert bármikor lecsaphat, és aki alatta marad, nem kap pontot. Minél később ugrasz ki, annál több pontot kapsz.', seconds: 60, arena: null, score: 'sajat', items: 0,
    rules: 'pres', hideClock: true, controls: { stick: false, buttons: [{ action: 'tap', label: 'KI!' }] } },
  { id: 'lift', name: 'Zörög a lift', family: 'bloff', verb: 'ERESZD KI!', hint: 'Csak amíg zörög a lift. A csendben mindenki rád néz.',
    leiras: 'Amíg zörög a lift, tartsd nyomva az ERESZD! gombot, hogy leereszd a felfújódott hasad. Engedd el, mielőtt csend lesz, mert akit rajtakapnak, újra felfújódik, és a leglaposabb has nyer.', seconds: 65, arena: null, score: 'sajat', items: 0,
    rules: 'lift', hideClock: true, controls: { stick: false, buttons: [{ action: 'hold', label: 'ERESZD!' }] } },
  { id: 'haz', name: 'Dől a ház', family: 'menekules', verb: 'FOGLALJ ABLAKOT!', hint: 'Egy ablakba egy fér. Lökd ki, aki benne van, mielőtt lecsapódik a fedél.',
    leiras: 'Húzd az ujjad a telefonon, és állj a padló egyik világos foltjára, mert oda ablak esik, és megúszod, amikor rátok dől a ház. Egy ablakba csak egy ember fér, ezért a LÖKÉS gombbal taszítsd ki onnan a többieket.', seconds: 75, arena: null, score: 'sajat', items: 0,
    rules: 'haz', hideClock: true, controls: { stick: true, buttons: [DASH] } },
  { id: 'szem', name: 'Szemdekázás', family: 'ugyesseg', verb: 'FEJELD TOVÁBB!', hint: 'Felfelé ugorva fejeld el. Ha állsz, vagy már esel, lenyeled.', leiras: 'Nyomd meg a FEJELD! gombot, mielőtt a te színedre váltó szemgolyó a fejedre esik, hogy felugorva továbbfejeld valakinek. Ha elvéted, lenyeled, és a harmadik után kiesel.', seconds: 60, arena: null, score: 'sajat', items: 0,
    rules: 'szem', hideClock: true, controls: { stick: false, buttons: [{ action: 'tap', label: 'FEJELD!' }] } },
  { id: 'csik', name: 'Trutyicsík', family: 'menekules', verb: 'HÍZLALD A CSÍKOD!', hint: 'Szedd fel a trutyit, az arany ötöt ér! Ne menj neki másnak vagy a csíkjának.',
    leiras: 'Húzd az ujjad a telefonon, és szedd fel a cseppeket, mert pontot érnek, és hosszabb lesz tőlük a csíkod. Ha valaki a csíkodnak ütközik, 10 pontot kapsz, de ha te ütközöl, pontokat vesztesz.', seconds: 60, arena: null, score: 'sajat', items: 0,
    rules: 'csik', controls: { stick: true, buttons: [] } },
  { id: 'kosar', name: 'Két kosár', family: 'bloff', verb: 'VÁLASSZ KOSARAT!', hint: 'A nehezebb kosár leszakad. Egy súly egy főnek számít, a lufi eggyel könnyít.',
    leiras: 'Válassz titokban kosarat a BAL vagy a JOBB gombbal, mert a nehezebb kosár a végén leszakad. Egy súly annyit nyom, mint egy játékos, és ha fent maradsz, annyi pontot kapsz, ahányan lezuhantak.', seconds: 60, arena: null, score: 'sajat', items: 0,
    rules: 'kosar', hideClock: true, controls: { stick: false, buttons: [{ action: 'left', label: 'BAL' }, { action: 'right', label: 'JOBB' }] } },
  { id: 'kar', name: 'Söprögető', family: 'ugyesseg', verb: 'UGORD ÁT!', hint: 'Akit elkap a kar, az kiesett.',
    leiras: 'Nyomd meg az UGRÁS gombot, amikor a forgó rúd majdnem odaér hozzád, mert akit eltalál, kiesik a menetből. A rúd egyre gyorsul, és minél tovább bírod, annál több pontot kapsz.', seconds: 110, arena: 'korong', score: 'sajat', items: 0,
    rules: 'kar', hideClock: true, controls: { stick: false, buttons: [JUMP] } },
  { id: 'korong', name: 'Utolsó talpon', family: 'lokes', verb: 'LÖKD LE ŐKET!', hint: 'Aki leesik, a következő menetben tér vissza. Ahol felpuffad a tabletta, onnan fuss, mert kilő!',
    leiras: 'Húzd az ujjad a telefonon, hogy mozogj, és a LÖKÉS gombbal taszítsd le a többieket az olvadó tablettáról. Ahol felpuffad, onnan fuss, mert kilő, és minél tovább maradsz fent, annál több pontot kapsz.', seconds: 90, arena: 'korong', score: 'sajat', items: 0,
    rules: 'korong', mods: { speed: 0.76, dash: 0.7 }, hideClock: true, controls: { stick: true, buttons: [DASH] } },
  { id: 'defib', name: 'Defibrillátor', family: 'ritmus', verb: 'TARTSD A RITMUST!', hint: 'Üsd a ritmust a gombon, és folytasd, ha elhallgat a szív.', leiras: 'Nyomd a SOKK! gombot a szív nyolc dobbanására, és amikor elhallgat, üsd tovább ugyanabban a ritmusban még nyolcszor. Csak a csendben ütött nyolc ér pontot, és annál többet, minél pontosabb vagy.', seconds: 70, arena: null, score: 'sajat', items: 0,
    rules: 'defib', hideClock: true, controls: { stick: false, buttons: [{ action: 'tap', label: 'SOKK!' }] } },
  { id: 'csurig', name: 'Csurig', family: 'idegek', verb: 'TÖLTSD CSURIG!', hint: 'Állítsd meg a mutatót a tízesnél, vagy hagyd ki a töltést, ha már sok a hab.',
    leiras: 'Állítsd meg a mutatót a TÖLTSD! gombbal közel a tízeshez, de ne fölötte, mert annyi pontot kapsz, amennyit mutat. Ha már sok a hab, inkább ne nyomj semmit, mert aki akkor tölt, amikor kifut, elveszti a lombik pontjait.', seconds: 75, arena: null, score: 'sajat', items: 0,
    rules: 'csurig', hideClock: true, controls: { stick: false, buttons: [{ action: 'tap', label: 'TÖLTSD!' }] } },
  { id: 'csempe', name: 'Csempejárat', family: 'memoria', verb: 'JEGYEZD MEG!', hint: 'Jegyezd meg a világos utat! A repedt csempéről lépj tovább.',
    leiras: 'Jegyezd meg a felvillanó csempéket, aztán húzd az ujjad a telefonon, és csak azokon lépkedj a célig, mert a többi beszakad. Pontot kapsz a célért, a piruláért és minden csempéért, amelyre elsőként lépsz.', seconds: 90, arena: null, score: 'sajat', items: 0,
    rules: 'csempe', hideClock: true, controls: { stick: true, buttons: [] } },
  { id: 'lombik', name: 'Forró lombik', family: 'menekules', verb: 'ADD TOVÁBB!', hint: 'Érj hozzá valakihez, mielőtt felrobban nálad. Az utolsó duplán számít.',
    leiras: 'Ha nálad van a lombik, húzd az ujjad a telefonon, és érj hozzá valakihez, hogy átadd neki. Ha másnál van, menekülj előle, mert bármikor felrobbanhat, és akinél robban, nem kap pontot.', seconds: 80, arena: null, score: 'sajat', items: 0,
    rules: 'lombik', hideClock: true, controls: { stick: true, buttons: [] } },
  { id: 'futoszalag', name: 'Futószalag', family: 'ugyesseg', verb: 'KAPD EL!', hint: 'Csak azt kapd el, ami a receptedhez kell.', leiras: 'Nyomd meg a KAPD EL! gombot, amikor a szalag olyan ételt hoz eléd, amely rajta van a recepteden. A jó falat egy pontot ér, a rossz elvisz egyet, és ráadást kapsz, ha hamar megvan mind az öt.', seconds: 75, arena: null, score: 'sajat', items: 0,
    rules: 'futoszalag', hideClock: true, controls: { stick: false, buttons: [{ action: 'tap', label: 'KAPD EL!' }] } },
  { id: 'kiomlott', name: 'Kiömlött!', family: 'menekules', verb: 'FUSS!', hint: 'Az alacsonyat ugord át, a magas alatt csússz át.',
    leiras: 'Az alacsony akadálynál az UGRÁS, a magasnál a CSÚSZÁS gombot nyomd meg, mert a harmadik hiba után elnyel a hullám. Onnan akadályt dobhatsz a többiek elé, és ha kiejtesz vele valakit, visszatérsz.', seconds: 75, arena: null, score: 'sajat', items: 0,
    rules: 'kiomlott', hideClock: true, controls: { stick: false, buttons: [JUMP, { action: 'dash', label: 'CSÚSZÁS' }] } },
  { id: 'szkenner', name: 'Szkenner-teszt', family: 'idegek', verb: 'FAGYJ MEG!', hint: 'Zöldnél fuss, sárgánál engedd el a gombot. Pirosnál a lézer figyel!',
    leiras: 'Zöldnél tartsd nyomva a FUSS! gombot, de sárgánál engedd el, mert akit a lézer pirosnál futáson kap, kiesik a futamból. Három futam lesz, és mindegyikben annyi pontot kapsz, ahány társadat megelőzted.', seconds: 60, arena: null, score: 'sajat', items: 0,
    rules: 'szkenner', hideClock: true, controls: { stick: false, buttons: [{ action: 'hold', label: 'FUSS!' }] } },
  { id: 'mutagen', name: 'Mutagén-terítés', family: 'ugyesseg', verb: 'FESD ÁT!', hint: 'Fuss át mások nyomain is. A végén a legtöbb festett terület nyer!',
    leiras: 'Húzd az ujjad a telefonon, és járj be minél nagyobb területet, mert amerre futsz, a te színed marad a padlón. A többiek nyomát is átfestheted, és a végén a legnagyobb terület nyer.', seconds: 32, arena: null, score: 'sajat', items: 0,
    rules: 'mutagen', hideClock: true, controls: { stick: true, buttons: [] } },
  { id: 'kabel', name: 'Mutáns-kötélhúzás', family: 'ritmus', verb: 'HÚZZÁTOK!', hint: 'Nyomkodd gyorsan a gombot, hogy az ellenfél a savba zuhanjon!',
    leiras: 'Nyomkodd a HÚZD! gombot olyan gyorsan, ahogy csak tudod, hogy a csapatod magához húzza a fényjelzőt. Három menet lesz, mindig új csapatokkal, és az a csapat kap több pontot, amelyik erősebben húz.', seconds: 45, arena: null, score: 'sajat', items: 0,
    rules: 'kabel', hideClock: true, controls: { stick: false, buttons: [{ action: 'tap', label: 'HÚZD!' }] } },
  { id: 'kapszula', name: 'Instabil lombik', family: 'ugyesseg', verb: 'GYŰJTSD AZ ARANYAT!', hint: 'Gyors sorozatban többet ér az arany. A sav pontot visz el, a lila minta savat fröccsent a többiekre.',
    leiras: 'Húzd az ujjad a telefonon, és gurulj sietve az arany mintákra, mert gyors egymásutánban többet érnek. A zöld savat kerüld el, de ha te éred el elsőként a lila mintát, savat fröccsentesz a többiekre.', seconds: 45, arena: null, score: 'sajat', items: 0,
    rules: 'kapszula', controls: { stick: true, buttons: [] } },
  { id: 'zuhanas', name: 'Zuhanórepülés', family: 'menekules', verb: 'TALÁLD EL A RÉST!', hint: 'Minden ütközés közelebb lök a viharfelhőhöz, a harmadik után megcsap a villám. A nehezék visszahúz.',
    leiras: 'Tartsd nyomva a BAL vagy a JOBB gombot, hogy átférj a piros fények közti réseken. A harmadik ütközés után megcsap a villám és kiesel, de a felhőről még dobhatsz csavart a többiekre.', seconds: 130, arena: null, score: 'sajat', items: 0,
    rules: 'zuhanas', hideClock: true, controls: SIDES },
  { id: 'rontgen', name: 'Röntgen', family: 'idegek', verb: 'MIT NYELT LE?', hint: 'A kép lassan kitisztul. A korai jó tipp többet ér, de csak egy tipped van.',
    leiras: 'Nézd a szörny lassan kitisztuló röntgenképét, és nyomd meg a telefonodon annak a tárgynak a nevét, amelyet lenyelt. Minél hamarabb találod ki, annál több pontot kapsz, de körönként csak egy tipped van.', seconds: 90, arena: null, score: 'sajat', items: 0,
    // A gombok felirata körönként más, ezt a szabályok adják.
    rules: 'rontgen', hideClock: true, controls: { stick: false, buttons: (['v1', 'v2', 'v3', 'v4'] as const).map((action) => ({ action, label: '' })) } },
  { id: 'csontdaru', name: 'Csontdaru', family: 'ugyesseg', verb: 'ÉPÍTS TORNYOT!', hint: 'Ejtsd középre a csontot. Ha többször egymás után mellé ejted, az egész torony összedől!',
    leiras: 'Nyomd meg az EJTSD! gombot, amikor a lengő csont pont a tornyod fölött van, mert három mellé ejtett csonttól az egész torony összedől. A legmagasabb torony nyer, és plusz pont jár a leghosszabb pontos sorozatért.', seconds: 50, arena: null, score: 'sajat', items: 0,
    rules: 'csontdaru', hideClock: true, controls: { stick: false, buttons: [{ action: 'tap', label: 'EJTSD!' }] } },
  { id: 'gumikar', name: 'Gumikar', family: 'ugyesseg', verb: 'KAPD EL!', hint: 'Kapd el a koronás bogarat, kerüld a bombákat!',
    leiras: 'Nyomd meg a KAPD EL! gombot, amikor a színes fénycsíkod a kiszemelt lényre ér. A lény alá írt szám a pontja: a kicsi többet ér, az aranybogár kilencet, a bomba négyet levon.', seconds: ROUND + 4, arena: null, score: 'sajat', items: 0,
    rules: 'gumikar', controls: { stick: false, buttons: [{ action: 'tap', label: 'KAPD EL!' }] } },
  { id: 'beka', name: 'Hol a béka?', family: 'memoria', verb: 'KÖVESD A BÉKÁT!', hint: 'Figyelj, a végén már át is ugrik!',
    leiras: 'Kövesd a béka álarcát, majd nyomd meg a helyét jelző 1, 2, 3 vagy 4 gombot. A találat két pontot ér, az utolsó négyet, és ha tévedsz, a fejeden landol.', seconds: 89, arena: null, score: 'sajat', items: 0,
    rules: 'beka', hideClock: true, controls: { stick: false, buttons: (['v1','v2','v3','v4'] as const).map((action,i) => ({ action, label: String(i+1) })) } },
  { id: 'kerek', name: 'Hörcsögkerék', family: 'ritmus', verb: 'TAPOSS!', hint: 'Váltogasd a lábad! Cserénél figyelj, banánnál állj meg!',
    leiras: 'Nyomd felváltva a BAL és JOBB gombot nyolcvanszor, de figyelj, mert időnként helyet cserélnek. Banánhéjnál állj meg, és ne kapkodj, mert kipörög a kerék.', seconds: 89, arena: null, score: 'sajat', items: 0,
    rules: 'kerek', hideClock: true, controls: { stick: false, gesture: 'futas', buttons: [{action:'left',label:'BAL'},{action:'right',label:'JOBB'}] } },
  { id: 'karate', name: 'Kriokarate', family: 'idegek', verb: 'TÖRD A JEGET!', hint: 'A sáv közepe többet ér. Három hiba után lefagysz, de figyelj: néha más kerül a bakra!',
    leiras: 'Nyomd meg az ÜSS! gombot, amikor a jelző a zöld sávba ér, a közepe többet ér. Néha gumi, óriástömb, csel, dobszó, lebegő vagy ingázó tömb jön, és a harmadik hibánál lefagy a kezed.', seconds: 89, arena: null, score: 'sajat', items: 0,
    rules: 'karate', hideClock: true, controls: { stick: false, gesture: 'sav', buttons: [{action:'tap',label:'ÜSS!'}] } },
  { id: 'csirke', name: 'Klóncsirke', family: 'szemmertek', verb: 'REPÍTSD EL!', hint: 'Hátszélben célozz 45° fölé, ellenszélben alá!',
    leiras: 'Húzd az ujjad a telefonon, és figyeld a szélzsákot: hátszélben célozz 45° fölé, ellenszélben alá. A színes sáv csak nagyjából mutatja, meddig repül a csirke.', seconds: 89, arena: null, score: 'sajat', items: 0,
    rules: 'csirke', hideClock: true, controls: { stick: false, gesture: 'szog', buttons: [] } },
  { id: 'mosoda', name: 'Sugármosoda', family: 'ugyesseg', verb: 'MOSD LE!', hint: 'Ami világít, azt háromszor súrold át! Vigyázz a galambbal!',
    leiras: 'Súrold át a sarat egyszer, a zöld foltokat háromszor, és figyelj a sárzáporokra. Minden koszosabb autóért pontot kapsz, egálnál az idő dönt, az utolsó kocsi dupláz.', seconds: 89, arena: null, score: 'sajat', items: 0,
    rules: 'mosoda', hideClock: true, controls: { stick: false, gesture: 'sikalas', buttons: [] } },
  { id: 'vagas', name: 'Vágd ketté!', family: 'szemmertek', verb: 'FELEZZ!', hint: 'Az utolsót, a hosszút két vonallal harmadold, és a vágások ne keresztezzék egymást!',
    leiras: 'Húzz egy vonalat a telefonon, hogy két egyenlő részt kapj. Minél pontosabb vagy, annál több pont jár, az utolsó, hosszú tárgyat pedig dupla pontért két vágással harmadold.', seconds: 89, arena: null, score: 'sajat', items: 0,
    rules: 'vagas', hideClock: true, controls: { stick: false, gesture: 'vagas', buttons: [] } },
  { id: 'puki', name: 'Pukivacsora', family: 'memoria', verb: 'MIT EVETT?', hint: 'Ma melyik étel hogyan pukizik? Minden vacsorán más! Hibátlan sorért plusz két pont jár.',
    leiras: 'Jegyezd meg az étlapról, melyik étel hogyan pukizik, mert minden vacsorán más, és utána csak a hangot és a felhőt kapod. Az ételek gombjaival tippelj sorban a telefonon, és minden jó tipp egy pont.', seconds: 94, arena: null, score: 'sajat', items: 0,
    rules: 'puki', hideClock: true, controls: { stick: false, buttons: ETELEK.slice(0, FOGAS).map((etel, i) => ({ action: (['v1', 'v2', 'v3', 'v4', 'v5'] as const)[i], label: ETEL_NEV[etel], etel })) } },
];

/** A hat pálya közös irányítása. Külön is kipróbálhatók a döntők, a minijátékok sorsolásában nem szerepelnek. */
export const FINALE: Mode = { id: 'donto', name: 'Selejtező', verb: 'MARADJ EGYBEN!', hint: 'Fuss ki a prés alól, ugord át a kart és a trutyit!',
    leiras: 'Húzd az ujjad a telefonon, fuss ki a prés alól, és az UGRÁS gombbal ugord át a rudat és a trutyit. A lehulló testrész egy életet ad, kiesés után szavazhatsz a gépekre, és az utolsó túlélő nyer.', seconds: 150, arena: null, score: 'sajat', items: 0,
  rules: 'donto', hideClock: true, controls: { stick: true, buttons: [JUMP] } };

/** A játszma közepén mindig ez jön: a nagy csata. Külön áll, így nem sorsolható, nem zárható ki, és nem is fajulhat el. A gombokat felvonásonként a szabályok adják. */
export const CSATA: Mode = { id: 'csata', name: 'A nagy csata', verb: 'CSATÁRA!', hint: 'Két legénység, három felvonás: ágyú, íj, kard. A végén mindenki együtt dönti le a királyt!',
  leiras: 'Két csapat küzd három felvonásban, és a telefonod mindig az éppen soros fegyvert mutatja. A várostrom két pontot ér, a győztes csapat pedig közösen lesz első.', seconds: 190, arena: null, score: 'sajat', items: 0,
  rules: 'csata', hideClock: true, controls: { stick: true, buttons: [HOLD] } };

/** A felhasználói próba után kivett játékok. Nem választhatók, a kijelző sem tölti be őket; a közös mechanikák tesztjei futnak rajtuk. */
const OLD: readonly Omit<Mode, 'leiras'>[] = [
  { id: 'reaktor', name: 'Túltöltött reaktor', verb: 'ENGEDD EL IDŐBEN!', hint: 'Minél tovább tartod, annál több pont. Az utolsó dupláz. Aki késik, repül.', seconds: 45, arena: null, score: 'sajat', items: 0,
    rules: 'reaktor', hideClock: true, controls: { stick: false, buttons: [HOLD] } },
  { id: 'sumo', name: 'Lökdösődő', verb: 'LÖKD LE ŐKET!', hint: 'Akit lelöksz, az 1 pont. Sajnos visszajön.', seconds: 40, arena: 'labor', score: 'lelokes', items: 0,
    controls: { stick: true, buttons: [DASH] } },
  { id: 'dobalo', name: 'Dobálózó', verb: 'DOBD MEG ŐKET!', hint: 'Kapj fel egy tartályt. Akit leversz vele, az 1 pont.', seconds: 40, arena: 'labor', score: 'lelokes', items: 5,
    controls: { stick: true, buttons: [GRAB] } },
  { id: 'soprogeto', name: 'Söprögető', verb: 'UGORD ÁT!', hint: 'Minden átugrott kar 1 pont.', seconds: 35, arena: 'labor', score: 'ugras', items: 0, sweeper: true,
    controls: { stick: false, buttons: [JUMP] } },
  { id: 'flipper', name: 'Flipper', verb: 'LÖKD NEKI!', hint: 'Lökd őket az ütközőknek. Akit lelöksz, az 1 pont.', seconds: 40, arena: 'labor', score: 'lelokes', items: 0,
    controls: { stick: true, buttons: [DASH] },
    elements: [
      { kind: 'bumper', x: 0, z: 0 }, { kind: 'bumper', x: 0, z: -7.4 }, { kind: 'bumper', x: 0, z: 7.4 },
      { kind: 'rugo', x: -3.1, z: 0 }, { kind: 'rugo', x: 3.1, z: 0 },
      { kind: 'hordo', x: -5.4, z: 3.1 }, { kind: 'hordo', x: 5.4, z: -3.1 }, { kind: 'hordo', x: 5.4, z: 3.1 }, { kind: 'hordo', x: -5.4, z: -3.1 },
    ] },
  { id: 'jegtoro', name: 'Jégtörő', verb: 'NE ÁLLJ MEG!', hint: 'Beszakad alattad a jég. Egy esés: -1 pont.', seconds: 40, arena: 'huto', score: 'tuleles', items: 0, grip: 0.7,
    controls: { stick: true, buttons: [JUMP] } },
  { id: 'szalag', name: 'Futószalag', verb: 'DOBD MEG ŐKET!', hint: 'Kapj fel egy tartályt. Akit leversz vele, az 1 pont. A szalag levisz.', seconds: 40, arena: 'menza', score: 'lelokes', items: 5,
    controls: { stick: true, buttons: [GRAB] },
    elements: [{ kind: 'hordo', x: -3, z: 0 }, { kind: 'hordo', x: 3, z: 0 }] },
  { id: 'csapda', name: 'Csapdaterem', verb: 'ÉLD TÚL!', hint: 'Egy esés: -1 pont. Itt minden meg akar ölni.', seconds: 35, arena: 'labor', score: 'tuleles', items: 0,
    controls: { stick: true, buttons: [] },
    elements: [
      // Négy fűrész, kettőskereszt alakban: sehol sem lehet büntetlenül ácsorogni.
      { kind: 'magnes', x: 0, z: 0 },
      { kind: 'fureszlap', x: -8, z: -3.4, to: { x: 8, z: -3.4 } }, { kind: 'fureszlap', x: 8, z: 3.4, to: { x: -8, z: 3.4 } },
      { kind: 'fureszlap', x: 5.6, z: -7.5, to: { x: 5.6, z: 7.5 } }, { kind: 'fureszlap', x: -5.6, z: 7.5, to: { x: -5.6, z: -7.5 } },
      { kind: 'akna', x: 0, z: 0 }, { kind: 'akna', x: 0, z: -6.8 }, { kind: 'akna', x: 0, z: 6.8 },
      { kind: 'gozfuvoka', x: -8, z: 0 }, { kind: 'gozfuvoka', x: 8, z: 0, delay: 1.5 },
    ] },
  { id: 'szallitas', name: 'Instabil szállítás', verb: 'NE EJTSD EL!', hint: 'Vidd a mintát a zöld lapra. Ha kapkodsz, leborul.', seconds: 40, arena: 'menza', score: 'sajat', items: 0,
    rules: 'szallitas', controls: { stick: true, buttons: [] } },
];
export const OLD_MODES: readonly Mode[] = OLD.map((m) => ({ ...m, leiras: m.hint }));
export const findMode = (id: string): Mode | undefined => (id === FINALE.id ? FINALE : id === CSATA.id ? CSATA : MODES.find((m) => m.id === id)) ?? OLD_MODES.find((m) => m.id === id);

/** Öt-hat játékosnál kisebb a mozgó bábuk helyigénye és az ütközési sugaruk. */
export function playerScale(id: string, count: number): number {
  if (id === 'donto') return count >= 5 ? 0.72 : 0.84;
  if (!['haz', 'csik', 'csempe', 'korong', 'lombik'].includes(id)) return 1;
  return count >= 6 ? 0.76 : count === 5 ? 0.82 : 1;
}
