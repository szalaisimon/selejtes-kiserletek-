import { Talca } from '../talca/rules.ts';
import type { DontoState } from '../state.ts';

/** Ideiglenes: a saját szabály elkészültéig a Billenő tálcáé fut. */
export class Mosas extends Talca {
  override state(): DontoState { return { ...super.state(), mosas: { szakasz: 1 } }; }
}
