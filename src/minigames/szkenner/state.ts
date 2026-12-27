export type Signal = 'green' | 'amber' | 'red' | 'finish';
export interface SzkennerState {
  kind: 'szkenner';
  signal: Signal;
  heat: number;
  out: boolean[];
}
