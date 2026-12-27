export interface KabelState {
  kind: 'kabel';
  heat: number;
  side: number[];
  offset: number;
  tension: number;
  remaining: number;
  winner: number | null;
}
