// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { bestMove, fromFen, legal, newGame, outcome, play, san, sqOf, type State } from './chess'

/* the number of positions after n moves: the standard way to prove a move generator */
function perft(st: State, depth: number): number {
  if (depth === 0) return 1
  return legal(st).reduce((n, m) => n + perft(play(st, m), depth - 1), 0)
}
const move = (st: State, from: string, to: string) => legal(st).find(m => m.from === sqOf(from) && m.to === sqOf(to))!

describe('chess rules', () => {
  it('counts the opening positions exactly', () => {
    expect(perft(newGame(), 1)).toBe(20)
    expect(perft(newGame(), 2)).toBe(400)
    expect(perft(newGame(), 3)).toBe(8902)
  })
  it('handles castling, en passant and promotion in a tricky position', () => {
    /* "Kiwipete": a position full of special moves */
    const kiwi = fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1')
    expect(perft(kiwi, 1)).toBe(48)
    expect(perft(kiwi, 2)).toBe(2039)
    const prom = fromFen('n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1')
    expect(perft(prom, 1)).toBe(24)
    expect(perft(prom, 2)).toBe(496)
  })
  it('finds mate and stalemate', () => {
    let st = newGame()
    for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) st = play(st, move(st, a, b))
    expect(outcome(st)).toEqual({ over: true, winner: 'b', why: 'checkmate' })
    expect(outcome(fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ over: true, winner: null, why: 'stalemate' })
  })
  it('writes moves the usual way', () => {
    const st = newGame()
    expect(san(st, move(st, 'g1', 'f3'))).toBe('Nf3')
    expect(san(st, move(st, 'e2', 'e4'))).toBe('e4')
  })
  it('takes a free queen and mates in one', () => {
    const free = fromFen('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1')
    const m = bestMove(free, 2, () => 0)!
    expect([m.from, m.to]).toEqual([sqOf('d2'), sqOf('d5')])
    const mate = fromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1')
    const m2 = bestMove(mate, 2, () => 0)!
    expect(outcome(play(mate, m2)).over).toBe(true)
  })
})
