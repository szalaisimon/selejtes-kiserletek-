import type { View } from '../../view.ts';
import type { DontoState } from '../state.ts';
import { talca } from '../talca/view.ts';

export const torony = (): View<DontoState> => talca();
