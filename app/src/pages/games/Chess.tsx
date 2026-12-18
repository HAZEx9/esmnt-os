// Quasar · designed and built by Haze
import { useEffect, useMemo, useState } from 'react'
import { bestMove, inCheck, kingSq, legal, newGame, outcome, play, positionKey, san, type Color, type Kind, type Move, type State } from '../../domain/chess'
import { GameFrame, useBest } from './kit'

/* our own set: simple shapes on a 45-unit square */
const SHAPES: Record<Kind, string> = {
  P: 'M22.5 11a5 5 0 0 1 3 9c2.6 1.6 4 4.4 4 7.5H15.5c0-3.1 1.4-5.9 4-7.5a5 5 0 0 1 3-9zM12.5 36c0-4 3-6.5 6-7.5h8c3 1 6 3.5 6 7.5z',
  R: 'M11 36v-4h23v4zM14 32l1.5-14h14L31 32zM12.5 18V11h4v3h3.5v-3h5v3h3.5v-3h4v7z',
  N: 'M13 36c0-6 3-9 7-12-3 1-6 0-7.5-2l6-9c1-2 3-4 6-4.5L25 6l2 3c5 1 8.5 6 8.5 13 0 6-2 10.5-2 14zM18.5 15.5a1.4 1.4 0 1 0 0 .1z',
  B: 'M22.5 7a2.5 2.5 0 1 1 0 .1zM22.5 10c4.5 3 8 7.5 8 12 0 3-2 5-4 6h-8c-2-1-4-3-4-6 0-4.5 3.5-9 8-12zM20.5 17l4 4M12 36c0-3.5 3-6 6-7h9c3 1 6 3.5 6 7z',
  Q: 'M9 14l4.5 14h18L36 14l-6.5 7-3.5-10-3.5 9-3.5-9-3.5 10zM12.5 36c0-3.5 1-6 1-6h18s1 2.5 1 6zM9 12.5a2 2 0 1 1 0 .1zM36 12.5a2 2 0 1 1 0 .1zM22.5 8.5a2 2 0 1 1 0 .1z',
  K: 'M21 5h3v4h4v3h-4v4h-3v-4h-4V9h4zM11 22c0-5 5-6.5 11.5-5.5C29 15.5 34 17 34 22c0 3-3 6-3 8H14c0-2-3-5-3-8zM12.5 36c0-3 1-5 1.5-6h17c.5 1 1.5 3 1.5 6z',
}
export function PieceIcon({ c, k }: { c: Color; k: Kind }) {
  return <svg className={`pc ${c}`} viewBox="0 0 45 45" aria-hidden="true"><path className="body" d={SHAPES[k]} /></svg>
}
const NAME: Record<Kind, string> = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }

type Mode = 'cpu' | 'two'
interface Turn { st: State; move: Move; san: string }

/* Mini-games › Chess. Against the computer (three levels) or two people on one screen. */
export function Chess() {
  const [mode, setMode] = useState<Mode>('cpu')
  const [level, setLevel] = useState<1 | 2 | 3>(2)
  const [side, setSide] = useState<Color>('w')
  const [st, setSt] = useState<State>(newGame)
  const [turns, setTurns] = useState<Turn[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [promo, setPromo] = useState<Move[] | null>(null)
  const [thinking, setThinking] = useState(false)
  const [wins, submitWin] = useBest('chess-wins')

  const history = useMemo(() => turns.map(t => positionKey(play(t.st, t.move))), [turns])
  const moves = useMemo(() => legal(st), [st])
  const end = useMemo(() => outcome(st, history), [st, history])
  const flip = mode === 'cpu' ? side === 'b' : false
  const cpuTurn = mode === 'cpu' && st.turn !== side && !end.over
  const last = turns.at(-1)?.move
  const checkSq = inCheck(st) ? kingSq(st.board, st.turn) : -1

  function apply(m: Move) {
    setTurns(t => [...t, { st, move: m, san: san(st, m) }])
    setSt(play(st, m))
    setSel(null); setPromo(null)
  }

  /* the computer moves after a short pause, so you see your own move land first */
  useEffect(() => {
    if (!cpuTurn) return
    setThinking(true)
    const t = setTimeout(() => {
      const m = bestMove(st, level)
      setThinking(false)
      if (m) apply(m)
    }, 350)
    return () => { clearTimeout(t); setThinking(false) }
  }, [cpuTurn, st]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (end.over && mode === 'cpu' && end.winner === side) submitWin((wins ?? 0) + 1)
  }, [end.over]) // eslint-disable-line react-hooks/exhaustive-deps

  function click(s: number) {
    if (end.over || cpuTurn) return
    const p = st.board[s]
    if (sel !== null) {
      const options = moves.filter(m => m.from === sel && m.to === s)
      if (options.length > 1) { setPromo(options); return }
      if (options.length === 1) { apply(options[0]); return }
    }
    setSel(p && p.c === st.turn ? (sel === s ? null : s) : null)
  }

  function reset(next?: Partial<{ mode: Mode; side: Color }>) {
    setSt(newGame()); setTurns([]); setSel(null); setPromo(null)
    if (next?.mode) setMode(next.mode)
    if (next?.side) setSide(next.side)
  }
  /* undo takes back your move and the computer's answer together */
  function undo() {
    const back = mode === 'cpu' ? (st.turn === side ? 2 : 1) : 1
    const keep = turns.slice(0, Math.max(0, turns.length - back))
    setTurns(keep); setSt(keep.length ? play(keep.at(-1)!.st, keep.at(-1)!.move) : newGame()); setSel(null)
  }

  const targets = new Set(sel === null ? [] : moves.filter(m => m.from === sel).map(m => m.to))
  const takenBy = (c: Color) => turns.filter(t => t.move.capture && t.st.turn === c).map(t => t.move.capture!)
  const who = (c: Color) => (mode === 'two' ? (c === 'w' ? 'White' : 'Black') : c === side ? 'You' : 'The computer')
  const status = end.over
    ? end.winner ? `${who(end.winner)} ${who(end.winner) === 'You' ? 'win' : 'wins'} by checkmate` : `Draw by ${end.why}`
    : thinking ? 'The computer is thinking…' : `${who(st.turn)} to move${checkSq >= 0 ? ' · check!' : ''}`

  const squares = Array.from({ length: 64 }, (_, s) => {
    const p = st.board[s], dark = ((s >> 3) + (s & 7)) % 2 === 1
    return (
      <button key={s} className={`sq${dark ? ' dark' : ''}${sel === s ? ' sel' : ''}${last && (last.from === s || last.to === s) ? ' last' : ''}${s === checkSq ? ' check' : ''}`}
        onClick={() => click(s)} aria-label={`${'abcdefgh'[s & 7]}${8 - (s >> 3)}${p ? `, ${p.c === 'w' ? 'white' : 'black'} ${NAME[p.k]}` : ''}`}>
        {p && <PieceIcon c={p.c} k={p.k} />}
        {targets.has(s) && (p ? <i className="ring" /> : <i className="dot" />)}
        {(flip ? (s & 7) === 7 : (s & 7) === 0) && <span className="coord">{8 - (s >> 3)}</span>}
      </button>
    )
  })

  const pairs: string[][] = []
  turns.forEach((t, i) => { if (i % 2 === 0) pairs.push([t.san]); else pairs[pairs.length - 1].push(t.san) })

  return (
    <GameFrame title="Chess" tagline="The classic. Play the computer or a colleague on the same screen." best={wins} extra={undefined}
      actions={<>
        <select className="input" aria-label="Opponent" value={mode === 'two' ? 'two' : `cpu${level}`} onChange={e => {
          const v = e.target.value
          if (v === 'two') reset({ mode: 'two' }); else { setLevel(Number(v.slice(3)) as 1 | 2 | 3); reset({ mode: 'cpu' }) }
        }}>
          <option value="cpu1">Computer · easy</option><option value="cpu2">Computer · normal</option><option value="cpu3">Computer · hard</option><option value="two">Two players</option>
        </select>
        {mode === 'cpu' && <button className="btn ghost" onClick={() => reset({ side: side === 'w' ? 'b' : 'w' })}>Play as {side === 'w' ? 'black' : 'white'}</button>}
        <button className="btn ghost" onClick={undo} disabled={!turns.length || thinking}>Undo</button>
        <button className="btn" onClick={() => reset()}>New game</button>
      </>}
      help={<>
        <p>Click a piece, then a highlighted square. Dots are moves; rings are captures.</p>
        <ul><li>Castling, en passant and promotion all work.</li><li>Undo takes back your last move{mode === 'cpu' ? ' and the reply' : ''}.</li>
          <li>Draws: stalemate, fifty moves, three repeats, or too few pieces.</li></ul>
        <p>Your wins against the computer are counted as Best.</p>
      </>}>
      <div className="chesswrap">
        <div style={{ position: 'relative' }}>
          <div className={`board${flip ? ' flip' : ''}`} role="grid" aria-label="Chess board">{squares}</div>
          {promo && (
            <div className="promo" role="dialog" aria-label="Promote to">
              <div>{(['Q', 'R', 'B', 'N'] as Kind[]).map(k => (
                <button key={k} aria-label={NAME[k]} onClick={() => apply(promo.find(m => m.promo === k)!)}><PieceIcon c={st.turn} k={k} /></button>
              ))}</div>
            </div>
          )}
        </div>
        <div className="chessside">
          <div className={`chessstatus${checkSq >= 0 && !end.over ? ' check' : ''}`} aria-live="polite">
            <b>{status}</b><small>Move {st.full}</small>
          </div>
          <div className="captured" title="Taken by white">{takenBy('w').map((k, i) => <PieceIcon key={i} c="b" k={k} />)}</div>
          <div className="captured" title="Taken by black">{takenBy('b').map((k, i) => <PieceIcon key={i} c="w" k={k} />)}</div>
          <ol className="movelist" aria-label="Moves">{pairs.map((p, i) => <li key={i}><span>{p[0]}</span><span>{p[1] ?? ''}</span></li>)}</ol>
        </div>
      </div>
    </GameFrame>
  )
}
