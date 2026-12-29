import type { FinalId } from '../shared/dontok.ts';
import { Talca } from './donto/talca/rules.ts';
import { Kez } from './donto/kez/rules.ts';
import { Fagyaszto } from './donto/fagyaszto/rules.ts';
import { Torony } from './donto/torony/rules.ts';
import { Mosas } from './donto/mosas/rules.ts';
import { Gumikar } from './gumikar/rules.ts';
import type { GumikarState } from './gumikar/state.ts';
import { Zuhanas } from './zuhanas/rules.ts';
import type { ZuhanasState } from './zuhanas/state.ts';
import { Rontgen } from './rontgen/rules.ts';
import type { RontgenState } from './rontgen/state.ts';
import { Csontdaru } from './csontdaru/rules.ts';
import type { CsontdaruState } from './csontdaru/state.ts';
import { Szkenner } from './szkenner/rules.ts';
import type { SzkennerState } from './szkenner/state.ts';
import { Mutagen } from './mutagen/rules.ts';
import type { MutagenState } from './mutagen/state.ts';
import { Kabel } from './kabel/rules.ts';
import type { KabelState } from './kabel/state.ts';
import { Kapszula } from './kapszula/rules.ts';
import type { KapszulaState } from './kapszula/state.ts';
import { Lift } from './lift/rules.ts';
import type { LiftState } from './lift/state.ts';
import { Haz } from './haz/rules.ts';
import type { HazState } from './haz/state.ts';
import { Szem } from './szem/rules.ts';
import type { SzemState } from './szem/state.ts';
import { Csik } from './csik/rules.ts';
import type { CsikState } from './csik/state.ts';
import { Kosar } from './kosar/rules.ts';
import type { KosarState } from './kosar/state.ts';
import { Kar } from './kar/rules.ts';
import type { KarState } from './kar/state.ts';
import { Korong } from './korong/rules.ts';
import type { KorongState } from './korong/state.ts';
import { Pres } from './pres/rules.ts';
import type { PresState } from './pres/state.ts';
import { Reaktor } from './reaktor/rules.ts';
import type { ReaktorState } from './reaktor/state.ts';
import { Donto } from './donto/rules.ts';
import type { DontoState } from './donto/state.ts';
import { Defib } from './defib/rules.ts';
import type { DefibState } from './defib/state.ts';
import { Csurig } from './csurig/rules.ts';
import type { CsurigState } from './csurig/state.ts';
import { Csempe } from './csempe/rules.ts';
import type { CsempeState } from './csempe/state.ts';
import { Lombik } from './lombik/rules.ts';
import type { LombikState } from './lombik/state.ts';
import { Futoszalag } from './futoszalag/rules.ts';
import type { FutoszalagState } from './futoszalag/state.ts';
import { Kiomlott } from './kiomlott/rules.ts';
import type { KiomlottState } from './kiomlott/state.ts';
import type { Arena, Rules } from './rules.ts';
import { Szallitas } from './szallitas/rules.ts';
import type { SzallitasState } from './szallitas/state.ts';
import { Beka, type BekaState } from './beka/rules.ts';
import { Kerek, type KerekState } from './kerek/rules.ts';
import { Karate, type KarateState } from './karate/rules.ts';
import { Csirke, type CsirkeState } from './csirke/rules.ts';
import { Mosoda, type MosodaState } from './mosoda/rules.ts';
import { Vagas, type VagasState } from './vagas/rules.ts';
import { Puki } from './puki/rules.ts';
import type { PukiState } from './puki/state.ts';
import { Csata } from './csata/rules.ts';
import type { CsataState } from './csata/state.ts';

export type ExtraState = CsataState | PukiState | VagasState | MosodaState | CsirkeState | KarateState | KerekState | BekaState | GumikarState | ZuhanasState | RontgenState | CsontdaruState | KapszulaState | KabelState | MutagenState | SzkennerState | DefibState | CsurigState | CsempeState | LombikState | FutoszalagState | KiomlottState
  | DontoState | KarState | KorongState | KosarState | CsikState | SzemState | HazState | LiftState | PresState | ReaktorState | SzallitasState;
export type RulesId = ExtraState['kind'];

/** Minden döntőnek saját szabálya van. */
const DONTOK: Record<FinalId, new (arena: Arena) => Rules<DontoState>> = { szalag: Donto, kez: Kez, fagyaszto: Fagyaszto, torony: Torony, mosas: Mosas, talca: Talca };
export const RULES: Record<RulesId, (arena: Arena) => Rules<ExtraState>> = {
  csata: (a) => new Csata(a),
  beka: (a) => new Beka(a),
  kerek: (a) => new Kerek(a),
  karate: (a) => new Karate(a),
  csirke: (a) => new Csirke(a),
  mosoda: (a) => new Mosoda(a),
  vagas: (a) => new Vagas(a),
  puki: (a) => new Puki(a),
  gumikar: (a) => new Gumikar(a),
  zuhanas: (a) => new Zuhanas(a),
  rontgen: (a) => new Rontgen(a),
  csontdaru: (a) => new Csontdaru(a),
  szkenner: (a) => new Szkenner(a),
  mutagen: (a) => new Mutagen(a),
  kabel: (a) => new Kabel(a),
  kapszula: (a) => new Kapszula(a),
  donto: (a) => new DONTOK[a.finalId ?? 'szalag'](a),
  defib: (a) => new Defib(a),
  csurig: (a) => new Csurig(a),
  csempe: (a) => new Csempe(a),
  lombik: (a) => new Lombik(a),
  futoszalag: (a) => new Futoszalag(a),
  kiomlott: (a) => new Kiomlott(a),
  lift: (a) => new Lift(a),
  haz: (a) => new Haz(a),
  szem: (a) => new Szem(a),
  csik: (a) => new Csik(a),
  kosar: (a) => new Kosar(a),
  kar: (a) => new Kar(a),
  korong: (a) => new Korong(a),
  pres: (a) => new Pres(a),
  reaktor: (a) => new Reaktor(a),
  szallitas: (a) => new Szallitas(a),
};
