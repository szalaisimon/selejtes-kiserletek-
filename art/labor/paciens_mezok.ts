import { writeFileSync } from 'node:fs';
import { FIELDS, FIRST, FORKS, SECTIONS, TRACK } from '../../src/shared/palya.ts';

// `hely`: a mező sorszáma a SPOTS listában. `ut`: melyik mezőt melyikkel köti össze a fonal.
const ut = (Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).flatMap((s) => Array.from({ length: SECTIONS[s] - 1 }, (_, i) => [FIRST[s] + i, FIRST[s] + i + 1]));
for (const f of FORKS) ut.push([f.from, f.arm], [f.from, f.short], [f.armEnd, f.join], [f.shortEnd, f.join]);
writeFileSync(new URL('./ki/paciens/mezok.json', import.meta.url), JSON.stringify({ mezok: FIELDS.map((f, i) => ({ ...f, hely: TRACK[i] })), ut }));
