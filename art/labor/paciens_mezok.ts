import { writeFileSync } from 'node:fs';
import { FIELD_COUNT, FIELDS } from '../../src/shared/palya.ts';

writeFileSync(new URL('./ki/paciens/mezok.json', import.meta.url), JSON.stringify(FIELDS.slice(0, FIELD_COUNT)));
