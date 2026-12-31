/** What sticks out of each kind of crate, above y = 0. */
const INSIDE = {
  paper: '<path fill="#fff" d="M4 6v-18h18V6zM24 6v-22h18V6z"/><path fill="none" stroke-width="3" d="M8-6h10M28-10h10M28-3h10"/>',
  glass: '<path fill="#5cc27e" d="M6 6V-6l4-5v-8h7v8l4 5V6z"/><path fill="#c98a4c" d="M25 6V-6l4-5v-8h7v8l4 5V6z"/>',
  tins: '<path fill="#df3b30" d="M4 6v-18h17V6z"/><path fill="#7fb2dd" d="M25 6v-21h17V6z"/><path fill="#fff" d="M4-13h17v5H4zM25-16h17v5H25z"/>',
}
/** An open crate of something, with the top left corner of its front at (x, y). */
const crate = (kind: keyof typeof INSIDE, x: number, y: number, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn} 23 14)" stroke-width="5">${INSIDE[kind]}<path fill="${{ paper: '#3b82d6', glass: '#37a058', tins: '#ffbe3d' }[kind]}" d="M0 0h46l-2 27H2z"/><path fill="none" stroke-width="5" d="M16 11h14"/></g>`
/** The teddy that somebody threw out by mistake, sitting with its middle at (0, 0). */
const BEAR = '<g transform="translate(76 2)" stroke-width="5"><path fill="#b9773c" d="M-22 14q-14 2-13 12 2 8 16 5M22 14q14 2 13 12-2 8-16 5"/><ellipse cy="22" rx="20" ry="17" fill="#b9773c"/><circle cx="-15" cy="-17" r="8" fill="#b9773c"/><circle cx="15" cy="-17" r="8" fill="#b9773c"/><circle cy="-4" r="20" fill="#b9773c"/><ellipse cy="4" rx="9" ry="7" fill="#f3dcb4" stroke-width="3.500"/><g fill="#1d1e23" stroke="none"><circle cx="-8" cy="-8" r="3"/><circle cx="8" cy="-8" r="3"/><path d="M-4 0h8L0 5z"/></g><path fill="#df3b30" stroke-width="4" d="M0 18l-12-6v12zM0 18l12-6v12z"/></g>'
/** The truck's load: crates of recycling, piled up, with a bear on top. */
const PILE = crate('tins', 6, 91) + crate('paper', 54, 91) + crate('glass', 102, 91) + crate('glass', 28, 53, -3) + crate('tins', 78, 53, 4) + BEAR
const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** The truck seen from the side, about 250 × 175, wheels on y = 175. */
const truck = (load: string) => `
  <g stroke="#1d1e23" stroke-width="7" stroke-linejoin="round">
    ${load}
    <path fill="#df3b30" d="M4 118h148V52q0-12 12-12h38q12 0 18 10l22 40q4 7 4 16v38H4z"/>
    <path fill="#9fd0d8" d="M174 58h24q7 0 10 6l14 26h-48z"/>
    <path fill="#fff" stroke-width="5" d="M234 108h12v16h-12z"/><path fill="none" stroke-width="5" d="M8 131h142"/>
    <circle cx="48" cy="148" r="24" fill="#2f3138"/><circle cx="196" cy="148" r="24" fill="#2f3138"/><circle cx="48" cy="148" r="8" fill="#f3ead6"/><circle cx="196" cy="148" r="8" fill="#f3ead6"/>
  </g>`
/** The app icons: the loaded truck, about 256 × 196, from y = -20: the truck is where Tiny Tarmac's icon has it. */
export const ICON = truck(PILE)
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
/** The title lockup: road-sign slabs, the truck, and a plate for the game's name, in the yellow of TINY. All but the truck's load and the words is the same on every Odd Job. */
export const LOGO = `<svg class="logo-art" viewBox="0 -20 1000 620" role="img" aria-label="Tiny Tarmac: Garbage Collection">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="translate(560 27)"><path d="M2 40 30-12h70l54 50 50-2 46 66v60H4z"/></g><path d="M104 414h800l-14 102H90z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="translate(562 26)">${truck(PILE)}</g>
    <path fill="#ffbe3d" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M104 416h800l-14 100H90z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="88" fill="#26272d" textLength="716" lengthAdjust="spacingAndGlyphs">GARBAGE COLLECTION</text>
    ${outlined(`<text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" stroke-linejoin="round" paint-order="stroke">It all has to go somewhere.</text>`)}
  </g></svg>`
