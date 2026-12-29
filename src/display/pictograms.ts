/** Tömör, szabványtábla-szerű ábrák: játékonként egy, az ige mellé. Vastag vonalakból és egy fejből állnak. */
const man = (head: [number, number], ...limbs: string[]) =>
  `<circle cx="${head[0]}" cy="${head[1]}" r="8.5" fill="currentColor" stroke="none"/>${limbs.map((d) => `<path d="${d}"/>`).join('')}`;
const fill = (d: string) => `<path d="${d}" fill="currentColor" stroke="none"/>`;

const ART: Record<string, string> = {
  csata: man([24, 26], 'M24 46 24 68', 'M24 68 34 82 32 96', 'M24 68 12 82 10 96', 'M25 48 44 52', 'M24 48 38 60') + '<path stroke-width="6" d="M44 60 56 44M46 46 56 54"/>' + fill('M55 40 82 6 88 22 64 50z') + '<circle cx="82" cy="66" r="12" fill="currentColor"/><path stroke-width="5" d="M70 88 62 96M84 86 82 97M95 80 99 88"/>', // Szikével visszaütött savgolyó.
  csempe: man([46, 12], 'M45 30 43 46', 'M43 46 54 56 52 68', 'M43 46 32 54 22 50', 'M46 32 62 40', 'M44 32 30 38') + fill('M36 74h30l4 12H33zM4 74h26l-4 12H0zM72 56l24 10-9 12-24-10z') + '<path stroke-width="5" d="M74 44 80 34M88 49 95 45"/>', // Futás közben az egyik csempe kibillen mellőle.
  lombik: man([38, 50], 'M36 68 34 80', 'M34 80 48 83 53 93', 'M34 80 24 92 10 90', 'M37 70 56 58 58 44', 'M36 70 22 56 26 40') + fill('M34 4h16v9c9 4 14 10 14 17 0 5-3 9-7 9H27c-4 0-7-4-7-9 0-7 5-13 14-17z') + '<path stroke-width="5" d="M52 6C60 3 66 5 70 9M80 4 76 9M84 16 76 14M73 22 72 16"/>', // Feje fölött a sistergő lombikkal rohan.
  // A tömött kosár lent, a magányos fönt.
  kosar: '<path stroke-width="9" d="M50 24V96M5 34 95 11"/><path stroke-width="4" d="M4 34V70M40 26V70M60 20V48M96 12V48"/>' + [[11, 60, 5.5], [22, 59, 5.5], [33, 60, 5.5], [78, 37, 7.5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`).join('') + fill('M1 68h42c0 13-8 19-21 19S1 81 1 68zM57 47h42c0 13-8 19-21 19s-21-6-21-19z'),
  // Hason csúszik, és mindjárt belefut a saját kanyargó csíkjába.
  csik: man([64, 22], 'M53 29 34 40', 'M52 30 70 42', 'M50 29 44 14', 'M34 40 16 34', 'M34 40 26 52') + '<path stroke-width="15" d="M17 70C18 88 38 91 56 86S90 74 90 48V8"/>',
  // Fejére pattan egy óriási szemgolyó.
  szem: man([40, 57], 'M40 72 40 81', 'M40 81 52 87 52 94', 'M40 81 28 87 28 94', 'M41 73 56 67', 'M39 73 24 67') + '<circle cx="50" cy="25" r="19.500" stroke-width="7"/><circle cx="54" cy="28" r="8.500" fill="currentColor" stroke="none"/>' + '<path stroke-width="5" d="M8 34C10 24 14 17 20 11M84 12C90 19 93 26 94 36"/>',
  // Rádőlt a fal, ő meg az ablaknyílásban áll.
  haz: man([50, 14], 'M50 32 50 54', 'M50 54 43 78', 'M50 54 57 78', 'M50 35 32 24', 'M50 35 68 24') + fill('M15 50h16l-6 38h50l-6-38h16l13 48H2z'),
  // Tele hassal ereszt, a gáz mögötte gomolyog.
  lift: man([62, 13], 'M54 74 46 94 38 94', 'M72 72 74 94 84 94', 'M76 38 90 30') + '<circle cx="62" cy="50" r="20" fill="currentColor"/>' + fill('M4 74a9 9 0 0 1 10-13 11 11 0 0 1 20 4 8 8 0 0 1-3 15H12a7 7 0 0 1-8-6z'),
  // Kiugrik a lecsapó lap alól.
  pres: man([70, 40], 'M64 57 54 72', 'M54 72 68 80 64 96', 'M54 72 42 84 28 82', 'M65 58 82 64 92 56') + fill('M4 4h50v26H4zM22 0h14v6H22z') + '<path stroke-width="5" d="M12 40v10M28 40v16M44 40v8"/>',
  // Egyikük lök, a másik hátraesik a peremen.
  korong: man([28, 19], 'M29 38 24 58', 'M24 58 34 72 30 88', 'M24 58 12 70 8 88', 'M30 38 50 40') + man([76, 20], 'M70 37 62 56', 'M62 56 76 66 84 58', 'M62 56 70 74 82 78', 'M70 38 86 40') + fill('M0 92h58v8H0z'),
  // Karját hátrahúzva dob, a hordó repül.
  dobalo: man([34, 20], 'M34 38 32 60', 'M32 60 42 74 38 92', 'M32 60 20 74 12 90', 'M35 40 50 32 56 18', 'M34 40 18 48') + '<circle cx="80" cy="24" r="12" fill="currentColor" stroke="none"/>' + '<path stroke-width="5" d="M80 46 74 56M92 42 92 54"/>',
  // Hanyatt fekszik, a szív fölötte ver: a vonal egyetlen nagy tüske.
  defib: man([12, 74], 'M27 78 58 78', 'M58 78 74 66 88 78', 'M34 76 42 64') + fill('M0 90h100v8H0z') + '<path stroke-width="7" d="M2 34H28L36 44 48 8 60 54 68 34H98"/>',
  // Az asztalnál magasabb lombikból kifut a hab, ő meg fölülről önti tovább.
  csurig: man([76, 12], 'M76 30 80 52', 'M80 52 74 70 78 90', 'M80 52 92 68 90 90', 'M74 32 56 26') + '<path stroke-width="7" d="M16 40V56L4 82C2 90 6 95 14 95H42C50 95 54 90 52 82L40 56V40"/>' + fill('M8 78h40l4 16H4zM8 40a8 8 0 0 1 6-13 10 10 0 0 1 17-5 9 9 0 0 1 14 9 7 7 0 0 1-1 12l2 14-7-6-3-6H18l-6 14-5-4z') + '<path stroke-width="6" d="M50 22C44 20 42 22 41 26"/>',
  // Átugorja a csíkos rudat.
  kar: man([50, 12], 'M50 29 50 46', 'M50 46 66 50 58 62', 'M50 46 34 50 42 62', 'M50 32 70 22', 'M50 32 30 22') + fill('M2 74h16l8 14H10zM30 74h16l8 14H38zM58 74h16l8 14H66zM86 74h12v14h-4z'),
  // Lepattan a gombáról.
  flipper: man([62, 16], 'M56 32 46 46', 'M46 46 58 56 70 52', 'M46 46 44 60 54 68', 'M56 33 74 38', 'M54 34 40 26') + fill('M4 78c0-14 12-20 24-20s24 6 24 20zM18 80h20v12H18z') + '<path stroke-width="5" d="M8 44 2 36M24 40 24 30"/>',
  // Futás közben beszakad alatta a jég.
  jegtoro: man([56, 14], 'M52 32 46 50', 'M46 50 62 58 62 72', 'M46 50 32 62 18 60', 'M52 34 68 42 76 34', 'M52 34 36 36 32 46') + fill('M0 78h34l8 8-6 5 6 9H0zM100 78H66l-8 7 6 6-5 9h41z'),
  // Futószalagon dob.
  szalag: man([36, 14], 'M36 32 34 50', 'M34 50 44 60 42 74', 'M34 50 24 62 16 74', 'M37 34 52 28 58 16', 'M36 34 20 42') + '<circle cx="82" cy="22" r="11" fill="currentColor" stroke="none"/>' + '<rect x="4" y="80" width="92" height="17" rx="8.5" stroke-width="5"/>' + '<circle cx="14" cy="88.500" r="3.500" fill="currentColor" stroke="none"/><circle cx="50" cy="88.500" r="3.500" fill="currentColor" stroke="none"/><circle cx="86" cy="88.500" r="3.500" fill="currentColor" stroke="none"/>',
  // Menekül a fűrész elől.
  csapda: man([72, 16], 'M67 34 60 54', 'M60 54 76 64 74 82', 'M60 54 48 68 34 66', 'M67 36 82 46 92 38', 'M66 36 52 38 46 48') + fill(saw(20, 74, 21, 13)),
  // Fut, de a feje és az egyik keze már külön repül.
  donto: man([60, 12], 'M46 38 44 62', 'M44 62 60 72 58 94', 'M44 62 32 78 14 82', 'M45 40 26 50', 'M72 44 90 38') + '<path stroke-width="5" d="M40 8 34 14M90 56 84 62"/>',
  // Tálcán viszi a mintát, az meg dől lefelé.
  szallitas: man([30, 22], 'M31 40 28 60', 'M28 60 42 72 40 92', 'M28 60 20 76 6 86', 'M32 42 46 58 62 58') + '<path d="M56 60 94 60" stroke-width="8"/>' + fill('M67 13 90 21 78 55 55 47z') + '<path stroke-width="5" d="M85 7C91 9 95 13 96 19"/>',
  // Fut, mögötte átbukik a trutyihullám.
  szkenner: '<path d="M8 32V10H30M70 10H92V32M8 68V90H30M70 90H92V68M7 50H93"/><circle cx="50" cy="50" r="22"/>',
  mutagen: fill('M48 4Q64 32 78 47A35 35 0 1 1 18 47Z M26 62Q27 81 47 83V74Q36 73 35 62Z'),
  kabel: '<path d="M7 25L25 44L7 65M93 25L75 44L93 65M25 44H75M50 46V86"/>',
  kapszula: '<g transform="rotate(39 50 50)"><rect x="28" y="6" width="44" height="88" rx="22"/><path d="M29 50H71M42 25V34"/></g>',
  // Fejjel lefelé, széttárt karral zuhan, alatta rés a csövek között.
  zuhanas: man([50, 50], 'M50 33 50 18', 'M50 18 38 6', 'M50 18 62 6', 'M50 34 30 40', 'M50 34 70 40') + fill('M0 78h30v14H0zM70 78h30v14H70z') + '<path stroke-width="5" d="M16 12V44M84 12V44"/>',
  // Átvilágított has, benne egy villa.
  rontgen: '<rect x="8" y="8" width="84" height="84" rx="12" stroke-width="8"/><path stroke-width="6" d="M50 80V46M38 22V36C38 44 42 46 50 46S62 44 62 36V22M50 22V46M22 34H28M22 50H30M22 66H28M72 34H78M70 50H78M72 66H78"/>',
  // Horgon lógó csont a ferde torony fölött.
  beka: '<path d="M12 48Q3 10 34 15L43 25H57L66 15Q97 10 88 48C115 94 -15 94 12 48ZM32 57Q50 73 68 57M27 33v1M73 33v1"/>',
  kerek: '<circle cx="50" cy="50" r="43"/><circle cx="56" cy="31" r="6"/><path stroke-width="8" d="M25 51L42 41 61 51 74 42M48 46L38 64 23 67M38 61L59 67 62 77"/>',
  karate: '<path d="M12 42V16H88V84H12V42L50 58 88 42M50 58V82M34 16L53 29 42 39 61 51M12 25L50 40 88 25" stroke-width="8"/>',
  csirke: '<path d="M17 51L9 29 32 41Q54 41 54 28C54 6 81 8 81 28L94 36 79 42Q79 75 54 75H35Q11 75 10 46ZM38 75V90M57 75V90M34 52L49 57M69 27v1" stroke-width="8"/>',
  mosoda: '<path d="M12 72V53L25 29H75L88 53V72ZM12 51H88M26 61h5M69 61h5M22 75V84M78 75V84M50 4V14M20 6L27 15M80 6L73 15" stroke-width="8"/>',
  vagas: '<path d="M37 15Q3 25 9 67L24 85ZM62 85Q98 75 91 33L76 15ZM43 90L59 10" stroke-width="8"/>',
  // Fedeles tál, alóla pukifelhő szökik.
  puki: '<path d="M8 74H70M15 66Q15 36 39 36T63 66ZM39 36V28" stroke-width="8"/><path d="M20 90H58" stroke-width="6"/>' + fill('M66 34a9 9 0 0 1 5-16 12 12 0 0 1 22 2 8 8 0 0 1-1 16H73a8 8 0 0 1-7-2z') + '<path stroke-width="5" d="M74 58C80 56 82 52 81 46M84 66C91 63 94 57 93 48"/>',
  gumikar: '<path d="M5 44H48L63 27M5 60H48L63 77" stroke-width="10"/><circle cx="78" cy="52" r="13"/>',
  csontdaru: '<path stroke-width="6" d="M8 8H92M54 8V24"/><path stroke-width="11" d="M36 34H72M24 60H64M30 76H70M24 92H64"/>',
  kiomlott: man([72, 14], 'M67 32 61 52', 'M61 52 76 62 74 80', 'M61 52 50 66 36 66', 'M67 34 82 44 92 36', 'M66 34 52 38 48 48') + fill('M0 92V44C4 24 22 16 38 26 28 26 24 34 28 42 32 54 36 76 52 82L96 88V96H0z'),
  // Fogó csap le a szalagon jövő szendvicsre.
  futoszalag: '<path d="M50 2V14M50 14C22 14 10 30 20 52M50 14C78 14 90 30 80 52"/>' + fill('M34 56C34 40 66 40 66 56z') + '<path stroke-width="6" d="M33 65 67 65"/><path d="M8 80 92 80"/>' + fill('M12 90h12v8H12zM44 90h12v8H44zM76 90h12v8H76z'),
};
function saw(cx: number, cy: number, r1: number, r2: number, n = 9): string {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r2 : r1;
    return `${i ? 'L' : 'M'}${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join('') + 'z';
}
export const pictogram = (id: string) =>
  `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="10.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[id] ?? ''}</svg>`;
