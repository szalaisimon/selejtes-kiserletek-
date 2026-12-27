/** A hat kísérleti alany. Szín + jel + név mindig együtt jár, így színtévesztőként is egyértelmű. */
export const CHARACTERS = [
  { name: 'Agyas', color: '#ff4d4d', symbol: '<path d="M40 2 10 37h17l-5 25 32-37H36z"/>' },
  { name: 'Monokli', color: '#3d9bff', symbol: '<circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="14"/>' },
  { name: 'Bámész', color: '#ffd23d', symbol: '<circle cx="32" cy="16" r="14"/><circle cx="15" cy="47" r="13"/><circle cx="49" cy="47" r="13"/>' },
  { name: 'Csontos', color: '#4ddb6a', symbol: '<g transform="rotate(-45 32 32)"><path d="M12 25h40v14H12z"/><circle cx="7" cy="24" r="9"/><circle cx="7" cy="40" r="9"/><circle cx="57" cy="24" r="9"/><circle cx="57" cy="40" r="9"/></g>' },
  { name: 'Leárazott', color: '#c86bff', symbol: '<path d="M4 6h14v52H4zM25 6h7v52h-7zM39 6h21v52H39z"/>' },
  { name: 'Foltos', color: '#ff8f2e', symbol: '<path d="M32 21 51 2l11 11-19 19 19 19-11 11-19-19-19 19L2 51l19-19L2 13 13 2z"/>' },
] as const;

export const symbolSvg = (slot: number) =>
  `<svg class="sym" viewBox="-2 -2 68 68" fill="currentColor" aria-hidden="true">${CHARACTERS[slot].symbol}</svg>`;
export const upper = (s: string) => s.toLocaleUpperCase('hu');
