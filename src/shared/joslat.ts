import type { BoardState } from './palya.ts';
import { awards } from './palyaszoveg.ts';

/** Újévi jóslatok a végeredmény díjaihoz (`awards`): azt jövendölik meg, amiben a játékos aznap este kitűnt. */
export const JOSLATOK: Record<string, readonly string[]> = {
  Játékmester: ['Mindenben nyerni fogsz, ezért senki sem hív majd társasozni.', 'Elsőre összeraksz egy szekrényt. A megmaradt három csavarról nem beszélünk.'],
  Gyűjtő: ['Végre kidobod a felesleges kábeleket. Másnap pont az egyik kellene.', 'Megtelik a szatyrokkal teli szatyrod, és nyitsz egy másodikat.'],
  'Hajszálon múlt': ['Minden buszt elérsz, de mindig csak az utolsó ajtónál.', 'Határidő előtt két perccel leszel kész. Egész évben.'],
  Palacsinta: ['Sokat fogsz feküdni, és ezúttal önszántadból.', 'Egy vasárnap annyi palacsintát eszel, hogy te is olyan alakú leszel.'],
  Lökdösődő: ['Te érsz oda elsőként a svédasztalhoz. Mindig.', 'Találsz egy ajtót, amelyen az áll, hogy HÚZNI. Te tolni fogod.'],
  Csíkvadász: ['Nyomot hagysz a világban, főleg a frissen felmosott padlón.', 'Valaki rálép a cipőfűződre, és ezzel életre szóló barátság kezdődik.'],
  Szemfaló: ['Megakad a szemed valamin az akcióban, és rögtön kettőt veszel belőle.', 'Kétszer is megkóstolod, mielőtt megkérdezed, mi volt az.'],
  'Hangos has': ['Egy néma csendes értekezleten a hasad szólal meg először.', 'Te leszel a társaság hangja. Hogy melyik hangja, azt ne firtassuk.'],
  Kormos: ['Tartsd távol magad a kenyérpirítótól, legalább márciusig.', 'Fellobban körülötted valami. Reméljük, hogy a szerelem.'],
  Savfürdős: ['Az élet citromot ad, te pedig rögtön a szemedbe csavarod.', 'Kerüld a savanyú embereket. Az uborkával nem lesz baj.'],
  Habfürdős: ['Túltöltöd a mosógépet, de a konyha még sosem volt ilyen tiszta.', 'Kétszer fut ki a tejed, és mindkétszer pont akkor pislogsz.'],
  Ejtőernyős: ['Kiesel egy csoportos beszélgetésből, és ez lesz az év legjobb napja.', 'Egyszer leesel az ágyról, de talpra. Vagyis majdnem.'],
  Kockakirály: ['A szerencse melléd áll, igaz, a rossz sorban a pénztárnál.', 'Hatszor találsz parkolóhelyet elsőre. Oszd be!'],
  'Örök második': ['Valaki mindig előtted viszi el az utolsó pogácsát. A tepsi viszont a tiéd.', 'Te leszel az első, akinek a második hely is jól áll.'],
  'Bátor vesztes': ['Innen már csak felfelé vezet az út, de a lift sajnos nem működik.', 'Utolsónak érkezel egy buliba, és pont akkor hozzák ki a pizzát.'],
  Strapabíró: ['Túléled a januárt, a többi hónap pedig ráadás.'],
  Túlélő: ['A konditermi bérleted túlél téged. Vagyis a lelkesedésedet.'],
  'Csendes hős': ['Megöntözöl egy növényt, és az életben is marad.'],
  'Kísérleti alany': ['Kipróbálsz valami újat. A labor előre is köszöni az adatokat.'],
  'Biztos pont': ['Mindig nálad lesz a töltő, ezért mindig nálad lesz mindenki.'],
  'Hű társ': ['Valaki végre visszaadja, amit kölcsönkért. Az esernyőt ne várd.'],
};
/** Melyik évre szól: nyártól már a következőre. */
export const joslatEv = (now: Date) => now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0);
/** Helyenként egy jóslat. Aki nem játszott, az `null`. `n`: melyik változat jöjjön. */
export function joslatok(b: BoardState, n = 0): (string | null)[] {
  const out: (string | null)[] = b.playing.map(() => null);
  for (const { slot, title } of awards(b)) { const list = JOSLATOK[title]; out[slot] = list[(n + slot) % list.length]; }
  return out;
}
