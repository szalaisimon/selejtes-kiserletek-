/** A négyzet középpontja az origó. A szög nullája a pozitív z iránya. */
export const HALF = 10, SECTOR = 1.06, REACH = 0.26, ROUND = 40;
export const LOOT = {
  big:   { radius: 0.97, points: 1, speed: 9, color: '#47dcbc' },
  mid:   { radius: 0.75, points: 3, speed: 14, color: '#5cb6ff' },
  small: { radius: 0.55, points: 5, speed: 20, color: '#f380ff' },
  gold:  { radius: 0.57, points: 9, speed: 23, color: '#ffcb21' },
  bomb:  { radius: 0.73, points: -4, speed: 13, color: '#ff4a42' },
};
export type Kind = keyof typeof LOOT;
export interface Target { kind: Kind; x: number; z: number; owner: number; }
export interface Arm { x: number; z: number; axis: number; angle: number; length: number; back: boolean; }
export interface GumikarState {
  kind: 'gumikar'; arms: Arm[]; targets: Target[]; remaining: number;
}
