/** `alatt`: a prés alatt áll, `kint`: kiugrott, `lapos`: rajtamaradt. */
export type Where = 'ures' | 'alatt' | 'kint' | 'lapos';

export interface PresState {
  kind: 'pres';
  /** `be`: beállnak, `ereszkedik`: bármikor lecsaphat, `lent`: lecsapott, `fel`: felemelkedik, látszik, ki lapult ki. */
  phase: 'be' | 'ereszkedik' | 'lent' | 'fel';
  /** A szakaszból eltelt mp. */
  t: number;
  /** A préslap alja és a padló távolsága. */
  height: number;
  where: Where[];
  /** Hajszálon múlt: kiugrott, de a lap még odacsípte. A csapás után derül ki. */
  close: boolean[];
}

export const TOP = 7.2;
/** Ennél lejjebb nem fenyeget: a fejek fölött megáll. */
export const LOWEST = 3.3;
/** Ide ugranak ki, a kamera felé. */
export const SAFE_Z = 5.2;
