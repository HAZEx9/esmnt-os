// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { WORDS, isWord, mark, wordOfDay } from './letterlock'

describe('letterlock', () => {
  it('marks right places, wrong places and misses', () => {
    expect(mark('crane', 'cargo')).toEqual(['hit', 'near', 'near', 'out', 'out'])
    expect(mark('cargo', 'cargo')).toEqual(['hit', 'hit', 'hit', 'hit', 'hit'])
  })
  it('marks a repeated letter only as often as the answer has it', () => {
    expect(mark('geese', 'scene')).toEqual(['out', 'out', 'hit', 'near', 'hit'])
    expect(mark('llama', 'hello')).toEqual(['near', 'near', 'out', 'out', 'out'])
  })
  it('has a sound word list and the same word all day', () => {
    expect(WORDS.length).toBeGreaterThan(500)
    expect(WORDS.every(w => /^[a-z]{5}$/.test(w))).toBe(true)
    expect(isWord('PIANO')).toBe(true)
    expect(isWord('qzxvb')).toBe(false)
    expect(wordOfDay('2026-10-28')).toBe(wordOfDay('2026-10-28'))
    expect(WORDS).toContain(wordOfDay('2026-10-29'))
  })
})
