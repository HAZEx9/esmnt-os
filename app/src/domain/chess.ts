// Quasar · designed and built by Haze
/* Chess: the full rules (castling, en passant, promotion, check, mate, stalemate, the
   fifty-move rule, bare kings) and a small opponent that looks a few moves ahead.
   Squares are 0..63, a8 = 0 and h1 = 63, so row 0 is Black's back rank. */

export type Color = 'w' | 'b'
export type Kind = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'
export interface Piece { c: Color; k: Kind }
export interface Move { from: number; to: number; promo?: Kind; castle?: 'K' | 'Q'; ep?: boolean; capture?: Kind }
export interface State {
  board: (Piece | null)[]
  turn: Color
  castling: { wK: boolean; wQ: boolean; bK: boolean; bQ: boolean }
  ep: number | null          // the square a pawn may capture onto en passant
  half: number               // moves since a capture or pawn move, for the fifty-move rule
  full: number
}

const row = (s: number) => s >> 3
const col = (s: number) => s & 7
const at = (r: number, c: number) => (r < 0 || r > 7 || c < 0 || c > 7 ? -1 : r * 8 + c)
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export const sqName = (s: number) => `${'abcdefgh'[col(s)]}${8 - row(s)}`
export const sqOf = (name: string) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0])

export function fromFen(fen: string): State {
  const [pos, turn, cast, ep, half, full] = fen.split(' ')
  const board: (Piece | null)[] = []
  for (const ch of pos.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) board.push(null)
    else board.push({ c: ch === ch.toUpperCase() ? 'w' : 'b', k: ch.toUpperCase() as Kind })
  }
  return {
    board, turn: turn as Color,
    castling: { wK: cast.includes('K'), wQ: cast.includes('Q'), bK: cast.includes('k'), bQ: cast.includes('q') },
    ep: ep && ep !== '-' ? sqOf(ep) : null, half: Number(half ?? 0), full: Number(full ?? 1),
  }
}
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const newGame = () => fromFen(START)

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
const ROOK = [[-1, 0], [1, 0], [0, -1], [0, 1]]
const BISHOP = [[-1, -1], [-1, 1], [1, -1], [1, 1]]

/** is square s attacked by a piece of colour by? */
export function attacked(board: (Piece | null)[], s: number, by: Color): boolean {
  const r = row(s), c = col(s)
  const is = (t: number, ...ks: Kind[]) => { const p = t >= 0 ? board[t] : null; return !!p && p.c === by && ks.includes(p.k) }
  const pr = by === 'w' ? r + 1 : r - 1                     // a white pawn attacks upwards, so it sits below
  if (is(at(pr, c - 1), 'P') || is(at(pr, c + 1), 'P')) return true
  if (KNIGHT.some(([dr, dc]) => is(at(r + dr, c + dc), 'N'))) return true
  if (KING.some(([dr, dc]) => is(at(r + dr, c + dc), 'K'))) return true
  const ray = (dirs: number[][], ks: Kind[]) => dirs.some(([dr, dc]) => {
    for (let i = 1; i < 8; i++) {
      const t = at(r + dr * i, c + dc * i)
      if (t < 0) return false
      const p = board[t]
      if (p) return p.c === by && ks.includes(p.k)
    }
    return false
  })
  return ray(ROOK, ['R', 'Q']) || ray(BISHOP, ['B', 'Q'])
}

export const kingSq = (board: (Piece | null)[], c: Color) => board.findIndex(p => p?.c === c && p.k === 'K')
export const inCheck = (st: State, c: Color = st.turn) => attacked(st.board, kingSq(st.board, c), other(c))

function pseudo(st: State): Move[] {
  const { board, turn } = st
  const out: Move[] = []
  const push = (from: number, to: number, extra: Partial<Move> = {}) => {
    const cap = board[to]?.k ?? (extra.ep ? 'P' : undefined)
    out.push({ from, to, ...(cap ? { capture: cap } : {}), ...extra })
  }
  for (let s = 0; s < 64; s++) {
    const p = board[s]
    if (!p || p.c !== turn) continue
    const r = row(s), c = col(s)
    if (p.k === 'P') {
      const dir = turn === 'w' ? -1 : 1, startRow = turn === 'w' ? 6 : 1, lastRow = turn === 'w' ? 0 : 7
      const one = at(r + dir, c)
      const add = (to: number, extra: Partial<Move> = {}) => {
        if (row(to) === lastRow) for (const k of ['Q', 'R', 'B', 'N'] as Kind[]) push(s, to, { ...extra, promo: k })
        else push(s, to, extra)
      }
      if (one >= 0 && !board[one]) {
        add(one)
        const two = at(r + 2 * dir, c)
        if (r === startRow && !board[two]) push(s, two)
      }
      for (const dc of [-1, 1]) {
        const t = at(r + dir, c + dc)
        if (t < 0) continue
        if (board[t] && board[t]!.c !== turn) add(t)
        else if (t === st.ep) push(s, t, { ep: true })
      }
    } else if (p.k === 'N' || p.k === 'K') {
      for (const [dr, dc] of p.k === 'N' ? KNIGHT : KING) {
        const t = at(r + dr, c + dc)
        if (t >= 0 && board[t]?.c !== turn) push(s, t)
      }
      if (p.k === 'K') {
        const home = turn === 'w' ? 60 : 4, enemy = other(turn)
        const cK = turn === 'w' ? st.castling.wK : st.castling.bK, cQ = turn === 'w' ? st.castling.wQ : st.castling.bQ
        if (s === home && !attacked(board, home, enemy)) {
          if (cK && !board[home + 1] && !board[home + 2] && board[home + 3]?.k === 'R'
            && !attacked(board, home + 1, enemy) && !attacked(board, home + 2, enemy)) push(s, home + 2, { castle: 'K' })
          if (cQ && !board[home - 1] && !board[home - 2] && !board[home - 3] && board[home - 4]?.k === 'R'
            && !attacked(board, home - 1, enemy) && !attacked(board, home - 2, enemy)) push(s, home - 2, { castle: 'Q' })
        }
      }
    } else {
      const dirs = p.k === 'R' ? ROOK : p.k === 'B' ? BISHOP : [...ROOK, ...BISHOP]
      for (const [dr, dc] of dirs) {
        for (let i = 1; i < 8; i++) {
          const t = at(r + dr * i, c + dc * i)
          if (t < 0) break
          if (board[t]) { if (board[t]!.c !== turn) push(s, t); break }
          push(s, t)
        }
      }
    }
  }
  return out
}

export function play(st: State, m: Move): State {
  const board = st.board.slice()
  const p = board[m.from]!
  board[m.to] = m.promo ? { c: p.c, k: m.promo } : p
  board[m.from] = null
  if (m.ep) board[m.to + (p.c === 'w' ? 8 : -8)] = null
  if (m.castle === 'K') { board[m.to - 1] = board[m.to + 1]; board[m.to + 1] = null }
  if (m.castle === 'Q') { board[m.to + 1] = board[m.to - 2]; board[m.to - 2] = null }
  const castling = { ...st.castling }
  const touch = (s: number) => {
    if (s === 60) { castling.wK = false; castling.wQ = false }
    if (s === 4) { castling.bK = false; castling.bQ = false }
    if (s === 63) castling.wK = false
    if (s === 56) castling.wQ = false
    if (s === 7) castling.bK = false
    if (s === 0) castling.bQ = false
  }
  touch(m.from); touch(m.to)
  const ep = p.k === 'P' && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : null
  return {
    board, turn: other(st.turn), castling, ep,
    half: p.k === 'P' || m.capture ? 0 : st.half + 1,
    full: st.full + (st.turn === 'b' ? 1 : 0),
  }
}

export function legal(st: State): Move[] {
  return pseudo(st).filter(m => !inCheck(play(st, m), st.turn))
}

export type Outcome = { over: false } | { over: true; winner: Color | null; why: 'checkmate' | 'stalemate' | 'fifty moves' | 'not enough pieces' | 'repetition' }
export function outcome(st: State, history: string[] = []): Outcome {
  if (!legal(st).length) return inCheck(st) ? { over: true, winner: other(st.turn), why: 'checkmate' } : { over: true, winner: null, why: 'stalemate' }
  if (st.half >= 100) return { over: true, winner: null, why: 'fifty moves' }
  const rest = st.board.filter(p => p && p.k !== 'K') as Piece[]
  if (!rest.length || (rest.length === 1 && (rest[0].k === 'B' || rest[0].k === 'N'))) return { over: true, winner: null, why: 'not enough pieces' }
  const key = positionKey(st)
  if (history.filter(h => h === key).length >= 3) return { over: true, winner: null, why: 'repetition' }
  return { over: false }
}
export const positionKey = (st: State) =>
  st.board.map(p => (p ? (p.c === 'w' ? p.k : p.k.toLowerCase()) : '.')).join('') + st.turn + JSON.stringify(st.castling) + (st.ep ?? '')

/** short algebraic notation, for the move list */
export function san(st: State, m: Move): string {
  const p = st.board[m.from]!
  let s: string
  if (m.castle) s = m.castle === 'K' ? 'O-O' : 'O-O-O'
  else {
    const cap = m.capture ? 'x' : ''
    if (p.k === 'P') s = `${cap ? 'abcdefgh'[col(m.from)] : ''}${cap}${sqName(m.to)}${m.promo ? `=${m.promo}` : ''}`
    else {
      const twins = legal(st).filter(o => o.to === m.to && o.from !== m.from && st.board[o.from]?.k === p.k)
      const dis = !twins.length ? '' : twins.some(o => col(o.from) === col(m.from)) ? sqName(m.from)[1] : 'abcdefgh'[col(m.from)]
      s = `${p.k}${dis}${cap}${sqName(m.to)}`
    }
  }
  const next = play(st, m)
  return s + (inCheck(next) ? (legal(next).length ? '+' : '#') : '')
}

/* ------------------------------------------------------------------ the opponent */
const VALUE: Record<Kind, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 }
/* a small pull towards the centre for knights and pawns, so it does not shuffle aimlessly */
const CENTRE = [0, 1, 2, 3, 3, 2, 1, 0]
function evaluate(st: State): number {
  let score = 0
  st.board.forEach((p, s) => {
    if (!p) return
    let v = VALUE[p.k]
    if (p.k === 'N' || p.k === 'B') v += (CENTRE[row(s)] + CENTRE[col(s)]) * 4
    if (p.k === 'P') v += (p.c === 'w' ? 6 - row(s) : row(s) - 1) * 6 + CENTRE[col(s)] * 3
    score += p.c === 'w' ? v : -v
  })
  return st.turn === 'w' ? score : -score
}
const order = (ms: Move[]) => ms.sort((a, b) => (b.capture ? VALUE[b.capture] : 0) + (b.promo ? 800 : 0) - (a.capture ? VALUE[a.capture] : 0) - (a.promo ? 800 : 0))

function negamax(st: State, depth: number, alpha: number, beta: number): number {
  const ms = legal(st)
  if (!ms.length) return inCheck(st) ? -100000 - depth : 0
  if (depth === 0) return evaluate(st)
  for (const m of order(ms)) {
    const v = -negamax(play(st, m), depth - 1, -beta, -alpha)
    if (v >= beta) return beta
    if (v > alpha) alpha = v
  }
  return alpha
}

/** the opponent's move: level 1 looks one move ahead (with some chance), 3 looks three */
export function bestMove(st: State, level: 1 | 2 | 3 = 2, rand = Math.random): Move | null {
  const ms = order(legal(st))
  if (!ms.length) return null
  let best: Move[] = [], top = -Infinity
  for (const m of ms) {
    const v = -negamax(play(st, m), level - 1, -Infinity, -top + 1) + (level === 1 ? rand() * 60 : rand() * 8)
    if (v > top) { top = v; best = [m] } else if (v === top) best.push(m)
  }
  return best[Math.floor(rand() * best.length)]
}
