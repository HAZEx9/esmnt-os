// Quasar · designed and built by Haze
/* Cat avatars: everyone in ESMNT OS is one, a small 3D toy cat (drawn by lib/astro3d). A config
   picks the fur, the eyes, the face, the head and the backdrop; without one, a person gets their
   own cat made from their id, so it never changes. The part names are the old astronaut ones
   (suit is the fur, visor the eye colour, helmet the head shape) so every saved look still
   loads. New choices go at the END of a list: the first few of each are the ones a default is
   drawn from (see FIRST), so adding more never changes anyone's. */

export interface Astro {
  suit: string
  visor: string
  face: 'mirror' | 'smile' | 'cool' | 'wink' | 'wow' | 'grin' | 'sleepy' | 'love' | 'starry' | 'smirk'
  extra: 'none' | 'antenna' | 'beacon' | 'fin' | 'phones' | 'ears' | 'crown' | 'halo' | 'boppers' | 'sprout'
  sky: string
  planet: 'none' | 'ringed' | 'moon' | 'earth' | 'mars' | 'star' | 'rocket' | 'ufo'
  patch: string
  helmet: 'round' | 'square' | 'tall'
  marks: 'plain' | 'stripes' | 'duo' | 'belt'
  finish: 'matte' | 'gloss' | 'metal' | 'pearl'
}
export interface Choice<T> { id: T; name: string }

export const SUITS = [
  { id: 'white', name: 'Snow', c: '#F3F0EA' }, { id: 'orange', name: 'Ginger', c: '#EE9548' }, { id: 'blue', name: 'Blue grey', c: '#8C9AB0' },
  { id: 'green', name: 'Cream', c: '#E9D2A6' }, { id: 'purple', name: 'Lilac', c: '#B9A6CE' }, { id: 'red', name: 'Cinnamon', c: '#B8643A' },
  { id: 'yellow', name: 'Golden', c: '#E8B54A' }, { id: 'graphite', name: 'Grey', c: '#6B7080' },
  { id: 'pink', name: 'Pink', c: '#F2A7C2' }, { id: 'teal', name: 'Mint', c: '#8ED1C4' }, { id: 'navy', name: 'Smoke', c: '#4A5163' }, { id: 'black', name: 'Black', c: '#2A2C33' },
]
export const VISORS = [
  { id: 'gold', name: 'Amber', a: '#FFC94A', b: '#C98A1E' }, { id: 'blue', name: 'Blue', a: '#6FB6FF', b: '#1F4FB8' },
  { id: 'pink', name: 'Pink', a: '#FF9BCB', b: '#B8336F' }, { id: 'teal', name: 'Green', a: '#7EE08A', b: '#1D7A3A' },
  { id: 'violet', name: 'Violet', a: '#B996FF', b: '#5B2DB3' }, { id: 'night', name: 'Hazel', a: '#B9A05A', b: '#5A4A20' },
  { id: 'ember', name: 'Copper', a: '#FF8E5A', b: '#B3261E' }, { id: 'prism', name: 'Aqua', a: '#62E6F0', b: '#127A70' },
]
export const SKIES = [
  { id: 'navy', name: 'Navy', a: '#1B2A55', b: '#0B1024', glow: '#4C7DFF' }, { id: 'nebula', name: 'Nebula', a: '#5A2E8C', b: '#160B2E', glow: '#E255C8' },
  { id: 'teal', name: 'Teal', a: '#0F5C63', b: '#06191F', glow: '#39D6C8' }, { id: 'sunset', name: 'Sunset', a: '#E2683C', b: '#4A1748', glow: '#FFC36B' },
  { id: 'void', name: 'Void', a: '#22252D', b: '#08090C', glow: '#6C7488' }, { id: 'aurora', name: 'Aurora', a: '#1E7A5A', b: '#0B1530', glow: '#6BFFB0' },
  { id: 'rose', name: 'Rose', a: '#C2487E', b: '#33103A', glow: '#FFB0C8' }, { id: 'solar', name: 'Solar', a: '#F2A93B', b: '#8A2A1E', glow: '#FFE9A0' },
  { id: 'ice', name: 'Ice', a: '#8CC8EC', b: '#26508F', glow: '#E8FAFF' }, { id: 'crimson', name: 'Crimson', a: '#8C1F33', b: '#1E0712', glow: '#FF6B5E' },
]
export const ACCENTS = [
  { id: '#F0525B', name: 'Red' }, { id: '#4C8DFF', name: 'Blue' }, { id: '#F5C84B', name: 'Yellow' }, { id: '#3DBE7A', name: 'Green' }, { id: '#9C6BFF', name: 'Purple' },
  { id: '#FF8A3D', name: 'Orange' }, { id: '#F58BB8', name: 'Pink' }, { id: '#39D6C8', name: 'Aqua' }, { id: '#FFFFFF', name: 'White' }, { id: '#2B2E38', name: 'Black' },
]
export const FACES: Choice<Astro['face']>[] = [
  { id: 'mirror', name: 'Big eyes' }, { id: 'smile', name: 'Smile' }, { id: 'cool', name: 'Shades' }, { id: 'wink', name: 'Wink' }, { id: 'wow', name: 'Wow' },
  { id: 'grin', name: 'Grin' }, { id: 'sleepy', name: 'Sleepy' }, { id: 'love', name: 'Hearts' }, { id: 'starry', name: 'Starry' }, { id: 'smirk', name: 'Smirk' },
]
export const EXTRAS: Choice<Astro['extra']>[] = [
  { id: 'none', name: 'None' }, { id: 'antenna', name: 'Antenna' }, { id: 'beacon', name: 'Party hat' }, { id: 'fin', name: 'Tuft' },
  { id: 'phones', name: 'Headphones' }, { id: 'ears', name: 'Bow' }, { id: 'crown', name: 'Crown' }, { id: 'halo', name: 'Halo' }, { id: 'boppers', name: 'Boppers' }, { id: 'sprout', name: 'Sprout' },
]
export const PLANETS: Choice<Astro['planet']>[] = [
  { id: 'none', name: 'None' }, { id: 'ringed', name: 'Yarn ball' }, { id: 'moon', name: 'Moon' }, { id: 'earth', name: 'Fish' },
  { id: 'mars', name: 'Toy ball' }, { id: 'star', name: 'Star' }, { id: 'rocket', name: 'Rocket' }, { id: 'ufo', name: 'UFO' },
]
export const HELMETS: Choice<Astro['helmet']>[] = [
  { id: 'round', name: 'Round' }, { id: 'square', name: 'Chunky' }, { id: 'tall', name: 'Big ears' },
]
export const MARKS: Choice<Astro['marks']>[] = [
  { id: 'plain', name: 'Plain' }, { id: 'stripes', name: 'Tabby' }, { id: 'duo', name: 'Socks' }, { id: 'belt', name: 'Collar' },
]
export const FINISHES: Choice<Astro['finish']>[] = [
  { id: 'matte', name: 'Soft' }, { id: 'gloss', name: 'Glossy' }, { id: 'metal', name: 'Metal' }, { id: 'pearl', name: 'Pearl' },
]

/** what a look saved before these parts existed is filled with */
const PLAIN = { helmet: 'round', marks: 'plain', finish: 'matte' } as const

/* whole looks to start from */
const look = (o: Partial<Astro>): Astro => ({ suit: 'white', visor: 'blue', face: 'smile', extra: 'none', sky: 'navy', planet: 'none', patch: '#4C8DFF', ...PLAIN, ...o })
export const LOOKS: { name: string; a: Astro }[] = [
  { name: 'Moon cat', a: look({ suit: 'orange', visor: 'gold', face: 'mirror', marks: 'stripes', planet: 'moon', patch: '#F0525B' }) },
  { name: 'Stealth', a: look({ suit: 'black', visor: 'ember', face: 'cool', extra: 'fin', sky: 'crimson', patch: '#F0525B', finish: 'gloss' }) },
  { name: 'Bubblegum', a: look({ suit: 'pink', visor: 'pink', face: 'love', extra: 'ears', sky: 'rose', patch: '#FFFFFF', marks: 'duo', finish: 'pearl' }) },
  { name: 'DJ', a: look({ suit: 'navy', visor: 'teal', face: 'grin', extra: 'phones', sky: 'teal', patch: '#39D6C8', helmet: 'square', marks: 'belt' }) },
  { name: 'Lion king', a: look({ suit: 'yellow', visor: 'gold', face: 'smirk', extra: 'crown', sky: 'sunset', patch: '#FF8A3D', finish: 'metal' }) },
  { name: 'Seedling', a: look({ suit: 'green', visor: 'teal', face: 'sleepy', extra: 'sprout', sky: 'aurora', patch: '#F5C84B', helmet: 'tall' }) },
]

/* a small seeded random, so an id always gives the same cat */
function seeded(seed: string) {
  let h = 2166136261
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000 }
}
const pick = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length)]

/** any cat at all, from every choice there is */
export function randomAstro(r: () => number = Math.random): Astro {
  return {
    suit: pick(r, SUITS).id, visor: pick(r, VISORS).id, face: pick(r, FACES).id, extra: pick(r, EXTRAS).id,
    sky: pick(r, SKIES).id, planet: pick(r, PLANETS).id, patch: pick(r, ACCENTS).id,
    helmet: pick(r, HELMETS).id, marks: pick(r, MARKS).id, finish: pick(r, FINISHES).id,
  }
}

/* how many of each list a default is drawn from: the lists as they were when people first got
   theirs. The order of the draws matters too. */
const FIRST = { suit: 8, visor: 6, face: 5, extra: 4, sky: 6, planet: 4, patch: 6, helmet: 3, marks: 4 }
/** the cat a person is given */
export function astroFor(id: string): Astro {
  const r = seeded(`astro:${id}`)
  return {
    ...PLAIN,
    suit: pick(r, SUITS.slice(0, FIRST.suit)).id, visor: pick(r, VISORS.slice(0, FIRST.visor)).id, face: pick(r, FACES.slice(0, FIRST.face)).id,
    extra: pick(r, EXTRAS.slice(0, FIRST.extra)).id, sky: pick(r, SKIES.slice(0, FIRST.sky)).id, planet: pick(r, PLANETS.slice(0, FIRST.planet)).id,
    patch: pick(r, ACCENTS.slice(0, FIRST.patch)).id,
    helmet: pick(r, HELMETS.slice(0, FIRST.helmet)).id, marks: pick(r, MARKS.slice(0, FIRST.marks)).id,
  }
}

const ids = (xs: readonly { id: string }[]) => xs.map(x => x.id)
const CHOICES: { [K in keyof Astro]: readonly string[] } = {
  suit: ids(SUITS), visor: ids(VISORS), face: ids(FACES), extra: ids(EXTRAS), sky: ids(SKIES), planet: ids(PLANETS), patch: ids(ACCENTS), helmet: ids(HELMETS),
  marks: ids(MARKS), finish: ids(FINISHES),
}
const PARTS = Object.keys(CHOICES) as (keyof Astro)[]

/** a saved config, with anything missing or unknown filled in: the newer parts plainly, the
    rest from the person's own default */
export function cleanAstro(v: unknown, id: string): Astro {
  const d: Astro = { ...astroFor(id), ...PLAIN }, o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return Object.fromEntries(PARTS.map(k => [k, CHOICES[k].includes(o[k] as string) ? o[k] : d[k]])) as unknown as Astro
}
export const sameAstro = (a: Astro, b: Astro) => PARTS.every(k => a[k] === b[k])
