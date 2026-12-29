import type { RulesId } from './index.ts';
import { loadSzkenner } from './szkenner/view.ts';
import { loadMutagen } from './mutagen/view.ts';
import { loadKabel } from './kabel/view.ts';
import { loadKapszula } from './kapszula/view.ts';
import { loadDonto } from './donto/view.ts';
import { loadLift } from './lift/view.ts';
import { loadHaz } from './haz/view.ts';
import { loadSzem } from './szem/view.ts';
import { loadCsik } from './csik/view.ts';
import { loadKosar } from './kosar/view.ts';
import { loadKar } from './kar/view.ts';
import { loadKorong } from './korong/view.ts';
import { loadPres } from './pres/view.ts';
import { loadReaktor } from './reaktor/view.ts';
import { loadSzallitas } from './szallitas/view.ts';
import { loadDefib } from './defib/view.ts';
import { loadCsurig } from './csurig/view.ts';
import { loadCsempe } from './csempe/view.ts';
import { loadLombik } from './lombik/view.ts';
import { loadFutoszalag } from './futoszalag/view.ts';
import { loadKiomlott } from './kiomlott/view.ts';
// Ezek eleve prémium pályák, klasszikus változatuk nincs.
import { loadGumikar } from './gumikar/view.ts';
import { loadZuhanas } from './zuhanas/view.ts';
import { loadRontgen } from './rontgen/view.ts';
import { loadCsontdaru } from './csontdaru/view.ts';
import type { Load, View } from './view.ts';
import { loadBeka } from './beka/view.ts';
import { loadKerek } from './kerek/view.ts';
import { loadKarate } from './karate/view.ts';
import { loadCsirke } from './csirke/view.ts';
import { loadMosoda } from './mosoda/view.ts';
import { loadVagas } from './vagas/view.ts';
import { loadCsata } from './csata/view.ts';
import { loadPuki } from './puki/view.ts';

export const VIEWS: Record<RulesId, (load: Load) => Promise<View<any>>> = {
  csata: loadCsata,
  beka: loadBeka,
  kerek: loadKerek,
  karate: loadKarate,
  csirke: loadCsirke,
  mosoda: loadMosoda,
  vagas: loadVagas,
  puki: loadPuki,
  gumikar: loadGumikar,
  zuhanas: loadZuhanas, rontgen: loadRontgen, csontdaru: loadCsontdaru,
  szkenner: loadSzkenner,
  mutagen: loadMutagen,
  kabel: loadKabel,
  kapszula: loadKapszula,
  defib: loadDefib, csurig: loadCsurig, csempe: loadCsempe, lombik: loadLombik, futoszalag: loadFutoszalag, kiomlott: loadKiomlott,
  donto: loadDonto, lift: loadLift, haz: loadHaz, szem: loadSzem, csik: loadCsik, kosar: loadKosar, kar: loadKar, korong: loadKorong, pres: loadPres, reaktor: loadReaktor, szallitas: loadSzallitas,
};
