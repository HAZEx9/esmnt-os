// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { childrenOf, fill, landing, outline, roots, starterNodes, subtree } from './callTree'

describe('call tree starter', () => {
  const nodes = starterNodes()
  it('has a settlement and a validation call', () => {
    expect(roots(nodes).map(r => r.title)).toEqual(['Debt settlement call', 'Debt validation call'])
  })
  it('resolves every goto to a real node', () => {
    const gotos = nodes.filter(n => n.goto_id)
    expect(gotos.length).toBeGreaterThan(5)
    for (const n of gotos) expect(nodes.some(x => x.id === n.goto_id)).toBe(true)
  })
  it('a bare branch lands on its goto', () => {
    const bare = nodes.find(n => n.label === 'Gave an amount')!
    expect(landing(nodes, bare).title).toBe('How the program works')
  })
  it('reads the required disclosures before the close', () => {
    const d = nodes.find(n => n.title === 'Required disclosures')!
    expect(d.say).toMatch(/taxable/)
    expect(childrenOf(nodes, d.id).some(c => c.kind === 'objection')).toBe(true)
  })
  it('never promises results', () => {
    const text = nodes.map(n => n.say).join(' ').toLowerCase()
    for (const bad of ['guarantee', 'government program', 'will not affect your credit']) expect(text).not.toContain(bad)
  })
  it('outlines and collects subtrees', () => {
    const r = roots(nodes)[0]
    expect(outline(nodes, r.id)[0].n.id).toBe(r.id)
    expect(subtree(nodes, r.id).length).toBe(outline(nodes, r.id).length)
  })
  it('fills known placeholders and leaves the rest', () => {
    expect(fill('this is [your name] with [company]', { 'your name': 'Sami' })).toBe('this is Sami with [company]')
  })
})
