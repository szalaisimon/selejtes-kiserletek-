import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { csontvaz } from '../donto/kellek.ts';
import type { Load, Shot, View, ViewContext } from '../view.ts';
import { eg } from './eg.ts';
import { hajohely, ijhely, irany, varhely, type CsataState } from './state.ts';
import { tenger } from './tenger.ts';
import { var3 } from './var.ts';

/** A szárazföldön nagyobbak a figurák, hogy a hatalmas díszletben se vesszenek el. */
const NAGY = 1.25;
/** A nagy csata képe: három önálló díszlet, mindig csak az egyik látszik. Minden formája kódból készül, modellfájl nélkül. */
export async function loadCsata(_load: Load): Promise<View<CsataState>> {
  const root = new Group(), szin = [tenger(), eg(), var3()];
  for (const s of szin) { root.add(s.root); s.root.visible = false; }
  const zsoldos = csontvaz(root, '#fff6da');
  const shot: Shot = { ...szin[0].shot };
  let most = -1, dobas = 0;
  const szine = (ki: number) => (ki < 0 ? COLORS.length : ki);
  const view: View<CsataState> = {
    root, shot, background: szin[0].background, premium: true, shadows: false,
    update(s, ctx) {
      const n = s.fel - 1;
      if (n !== most) { most = n; szin.forEach((x, i) => { x.root.visible = i === n; }); szin[n].reset(); }
      szin[n].update(s, ctx, szine);
      Object.assign(shot, szin[n].shot);
      if (shot.yaw === undefined) shot.yaw = 0;
      figurak(s, ctx);
    },
    reset() { most = -1; for (const s of szin) s.reset(); },
  };
  function figurak(s: CsataState, ctx: ViewContext): void {
    zsoldos.node.visible = false;
    s.harcosok.forEach((k) => {
      const p = ctx.poses[k.ki], gyoz = s.nyer === k.cs, vege = s.sz === 'vege' || s.sz === 'dij', dij = s.sz === 'dij', nyert = dij ? s.pont[k.cs] >= s.pont[1 - k.cs] : gyoz;
      if (!p) {
        // A zsoldos csontváz ugyanott áll, ahol egy játékos állna.
        dobas += ctx.dt; const z = zsoldos.node; z.visible = true; z.scale.setScalar(s.fel > 1 ? 0.92 * NAGY : 0.92);
        if (s.fel === 1) { const h = hajohely(k, s.harcosok.filter((x) => x.cs === k.cs).length, s.ora); z.position.set(h.x, h.y, 0.2); z.rotation.set(0, irany(k.cs) * 1.15, h.dol); if (s.sz === 'vege' && s.nyer === 1 - k.cs) z.position.y -= 9 * Math.max(0, Math.min(1, (s.t - 2) / 2.2)); }
        else if (s.fel === 2) { z.position.set(ijhely(k), 0, 0); z.rotation.set(0, irany(k.cs) * 0.5, 0); } else { const h = varhely(k); z.position.set(h.x, 0, h.z); z.rotation.set(0, dij ? 0 : Math.PI, 0); }
        if (k.k > 0 || dij) zsoldos.integet(ctx.time); else { zsoldos.kar.forEach((o, m) => { o.rotation.z = (m ? -1 : 1) * 0.5; }); zsoldos.all.position.y = -0.52; }
        return;
      }
      p.floor = s.fel === 1 ? null : 0;
      if (s.fel === 1) p.node.rotation.z = 0;
      p.clip = k.k > 0 ? null : vege ? (nyert ? 'Win' : dij ? 'Laugh' : s.fel === 1 && s.t > 1.5 ? 'Fall' : 'Fear') : s.sz === 'robban' ? (s.t > 1.8 ? 'Win' : 'Fear') : s.sz === 'vs' || s.sz === 'cim' ? 'Idle' : s.fel === 1 && k.c !== null ? 'Fear' : 'Idle';
      if (vege || s.sz === 'robban') p.hold = null;
      p.node.scale.multiplyScalar(s.fel > 1 ? NAGY : 1.16);
    });
  }
  return view;
}
