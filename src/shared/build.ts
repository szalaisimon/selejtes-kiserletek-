declare const __BUILD__: string;
/** A build.mjs tölti ki. Ebből veszi észre a szerver, ha egy eszközön régi oldal maradt nyitva. */
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';
