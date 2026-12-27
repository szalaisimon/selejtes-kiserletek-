import type { RulesId } from '../minigames/index.ts';
import type { Stage } from './stage.ts';
import { loadPremium as szkenner } from '../minigames/szkenner/premium.ts';
import { loadPremium as mutagen } from '../minigames/mutagen/premium.ts';
import { loadPremium as kabel } from '../minigames/kabel/premium.ts';
import { loadPremium as kapszula } from '../minigames/kapszula/premium.ts';

type GameView = NonNullable<ReturnType<Stage['gameView']>>;
/** Az elkészült prémium pályák. Új játékhoz elég egy sor ide. */
const PREMIUM = { szkenner, mutagen, kabel, kapszula } as unknown as Partial<Record<RulesId, () => Promise<GameView>>>;

/** A grafika a közös kijelző helyi beállítása. A telefonok és a szerver nem váltanak módot. */
export function graphics(stage: Stage, button: HTMLButtonElement) {
  const key = 'selejtes.graphics', ids = Object.keys(PREMIUM) as RulesId[];
  const classic = new Map(ids.map((id) => [id, stage.gameView(id)!]));
  if ([...classic.values()].some((v) => !v)) { button.hidden = true; return; }
  let premium: Map<RulesId, GameView> | undefined;
  let active = false;
  async function select(enabled: boolean) {
    button.disabled = true;
    button.textContent = 'BETÖLTÉS…';
    try {
      // Egyszerre vált mind: ha egy kép hiányzik, marad a teljes klasszikus készlet.
      if (enabled) premium ??= new Map(await Promise.all(ids.map(async (id) => [id, await PREMIUM[id]!()] as const)));
      for (const id of ids) stage.replaceView(id, (enabled ? premium! : classic).get(id)!);
      active = enabled;
      button.title = `A Prémium ${ids.length} játéknál ad szebb pályát.`;
      try { localStorage.setItem(key, enabled ? 'premium' : 'classic'); } catch { /* privát ablak */ }
    } catch (error) {
      console.warn('A prémium pályák nem töltődtek be.', error);
      button.title = 'A betöltés nem sikerült. Kattints az újrapróbáláshoz!';
    } finally {
      button.disabled = false;
      button.setAttribute('aria-pressed', String(active));
      button.textContent = active ? 'GRAFIKA · PRÉMIUM' : 'GRAFIKA · KLASSZIKUS';
    }
  }
  button.onclick = () => { button.blur(); void select(!active); };
  // Gyenge gépen, a gyors indításnál a klasszikus az alap.
  const easy = new URLSearchParams(location.search).get('gyors') === '1';
  let saved = !easy;
  try { saved = (localStorage.getItem(key) ?? (easy ? 'classic' : 'premium')) === 'premium'; } catch { /* marad a prémium */ }
  void select(saved);
}
