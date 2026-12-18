// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { LOOKS, astroFor, cleanAstro, randomAstro, sameAstro } from './astronaut'

describe('cats', () => {
  it('gives an id the cat it has always had', () => {
    expect(astroFor('p1')).toMatchObject({ suit: 'yellow', visor: 'pink', face: 'smile', extra: 'beacon', sky: 'void', planet: 'moon', patch: '#9C6BFF' })
  })
  it('keeps a look saved before the newer parts, filling those plainly', () => {
    const old = { suit: 'red', visor: 'teal', face: 'wow', extra: 'fin', sky: 'void', planet: 'moon', patch: '#4C8DFF' }
    expect(cleanAstro(old, 'p1')).toEqual({ ...old, helmet: 'round', marks: 'plain', finish: 'matte' })
  })
  it('replaces unknown values with the default and keeps every valid one', () => {
    expect(cleanAstro({ suit: 'tartan' }, 'p1').suit).toBe('yellow')
    for (const l of [...LOOKS.map(x => x.a), ...Array.from({ length: 50 }, () => randomAstro())]) expect(sameAstro(cleanAstro(l, 'p1'), l)).toBe(true)
  })
})
