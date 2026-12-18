// Quasar · designed and built by Haze
import { useCallback, useEffect, useRef, useState } from 'react'
import { GM_BOSS_LIVES, GM_BOSS_N, GM_LIVES, blankMatches, rightAnswer, shuffled, type Question, type Quiz } from '../../domain/course'
import type { Progress } from '../../data/learning'
import { blip } from '../../components/Celebrate'

/* The course as a game: one level per chapter, each locked behind the one before, three
   lives a chapter, and a final boss over everything once they are all cleared. Deliberately
   colourless — the only colour is the green of a right answer and the red of a wrong one. */

/* right answers climb a semitone a time, so a run audibly builds and a miss resets it */
const sRight = (streak: number) => {
  const base = 587.33 * 2 ** (Math.min(12, Math.max(0, streak - 1)) / 12)
  blip([{ f: base, len: 0.09 }, { f: base * 1.5, at: 0.06, len: 0.13 }])
  if (streak && streak % 5 === 0) blip([{ f: base * 2, at: 0.16, len: 0.09, type: 'sine' }, { f: base * 2.5, at: 0.22, len: 0.09, type: 'sine' }, { f: base * 3, at: 0.28, len: 0.16, type: 'sine' }], 0.1)
}
const sWrong = () => { blip([{ f: 196, to: 138, len: 0.26, type: 'sawtooth' }], 0.11); blip([{ f: 130, to: 82, len: 0.28, type: 'square' }], 0.12) }
const sFail = () => blip([{ f: 311, len: 0.14, type: 'square' }, { f: 233, at: 0.13, len: 0.14, type: 'square' }, { f: 155, at: 0.26, len: 0.3, type: 'square' }], 0.12)
const sClear = () => blip([{ f: 523.25, len: 0.1 }, { f: 659.25, at: 0.09, len: 0.1 }, { f: 783.99, at: 0.18, len: 0.1 }, { f: 1046.5, at: 0.27, len: 0.24 }])
const sWin = () => blip([{ f: 523.25, len: 0.11 }, { f: 659.25, at: 0.1, len: 0.11 }, { f: 783.99, at: 0.2, len: 0.11 }, { f: 1046.5, at: 0.3, len: 0.11 }, { f: 783.99, at: 0.4, len: 0.11 }, { f: 1046.5, at: 0.5, len: 0.34 }])

/** a dealt question carries its own option order, so a restart re-orders them */
interface Dealt { q: Question; ref: string; stem: string; opts?: string[]; c?: number }
function deal(q: Question, ref: string, boss: boolean): Dealt {
  const d: Dealt = { q, ref, stem: (boss && q.boss) || q.q }
  if (q.blank) return d
  const opts = q.tf ? ['True', 'False'] : q.a!
  const idx = shuffled(opts.map((_, i) => i))
  return { ...d, opts: idx.map(i => opts[i]), c: idx.indexOf(q.c!) }
}
interface Run { ci: number; boss: boolean; name: string; pool: Dealt[]; i: number; lives: number; streak: number; best: number; right: number; missed: Dealt[]; phase: 'ask' | 'feedback' | 'failed' | 'cleared'; last: { ok: boolean; pick: number | string } | null }

export function CourseGame({ title, quiz, progress, onSave, onQuit }: {
  title: string; quiz: Quiz; progress: Progress; onSave: (p: Progress, bossBeaten: boolean) => void; onQuit: () => void
}) {
  const [run, setRun] = useState<Run | null>(null)
  const [typed, setTyped] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const open = (i: number) => i === 0 || !!progress.cleared[i - 1]
  const allCleared = quiz.chapters.every((_, i) => progress.cleared[i])

  const startChapter = (ci: number) => {
    const ch = quiz.chapters[ci]
    setTyped('')
    setRun({ ci, boss: false, name: ch.name, pool: shuffled(ch.qs).map(x => deal(x, ch.name, false)), i: 0, lives: GM_LIVES, streak: 0, best: 0, right: 0, missed: [], phase: 'ask', last: null })
  }
  const startBoss = () => {
    /* round-robin the chapters so no single one dominates the draw */
    const piles = quiz.chapters.map(ch => shuffled(ch.qs).map(x => deal(x, ch.name, true)))
    const out: Dealt[] = []
    for (let any = true; out.length < GM_BOSS_N && any;) {
      any = false
      for (const p of piles) if (p.length && out.length < GM_BOSS_N) { out.push(p.shift()!); any = true }
    }
    setTyped('')
    setRun({ ci: -1, boss: true, name: 'Final boss', pool: shuffled(out), i: 0, lives: GM_BOSS_LIVES, streak: 0, best: 0, right: 0, missed: [], phase: 'ask', last: null })
  }

  const finish = useCallback((r: Run) => {
    const acc = Math.round((r.right / r.pool.length) * 100)
    const next: Progress = { ...progress, cleared: { ...progress.cleared }, accuracy: { ...progress.accuracy } }
    if (r.boss) { next.boss = true; next.boss_accuracy = acc; sWin() }
    else { next.cleared[r.ci] = true; next.accuracy[r.ci] = acc; sClear() }
    onSave(next, r.boss)
  }, [progress, onSave])

  const next = useCallback(() => {
    if (!run || run.phase !== 'feedback') return
    setTyped('')
    if (run.lives <= 0) { setRun({ ...run, phase: 'failed' }); return }
    if (run.i + 1 >= run.pool.length) { finish(run); setRun({ ...run, phase: 'cleared' }); return }
    setRun({ ...run, i: run.i + 1, phase: 'ask', last: null })
  }, [run, finish])

  const answer = useCallback((pick: number | string) => {
    if (!run || run.phase !== 'ask') return
    const d = run.pool[run.i]
    const ok = d.q.blank ? blankMatches(d.q, String(pick)) : pick === d.c
    if (ok) {
      const streak = run.streak + 1
      sRight(streak)
      setRun({ ...run, phase: 'feedback', last: { ok, pick }, right: run.right + 1, streak, best: Math.max(run.best, streak) })
      return
    }
    const lives = run.lives - 1
    if (lives <= 0) sFail(); else sWrong()
    setRun({ ...run, phase: 'feedback', last: { ok, pick }, streak: 0, lives, missed: [...run.missed, d] })
  }, [run])

  /* a right answer does not need reading - keep the pace up */
  useEffect(() => {
    if (run?.phase === 'feedback' && run.last?.ok) { const t = setTimeout(next, 620); return () => clearTimeout(t) }
  }, [run, next])
  useEffect(() => { if (run?.phase === 'ask' && run.pool[run.i].q.blank) input.current?.focus() }, [run])

  /* 1-4 to answer, Enter to carry on - played with hands on the keys */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!run) return
      const tag = (e.target as HTMLElement).tagName
      if ((tag === 'INPUT' && e.target !== input.current) || tag === 'SELECT' || tag === 'TEXTAREA') return
      const d = run.pool[Math.min(run.i, run.pool.length - 1)]
      if (e.key === 'Enter') {
        e.preventDefault()
        if (run.phase === 'ask' && d.q.blank) answer(typed)
        else if (run.phase === 'feedback') next()
        return
      }
      if (run.phase !== 'ask' || d.q.blank) return
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= (d.opts?.length ?? 0)) { e.preventDefault(); answer(n - 1) }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [run, typed, answer, next])

  const head = (t: string, sub: string) => (
    <div className="rhead"><div><b>{t}</b><small>{sub}</small></div><button className="btn ghost" onClick={onQuit}>Leave the game</button></div>
  )

  if (!run) {
    const done = quiz.chapters.filter((_, i) => progress.cleared[i]).length
    const n = Math.min(GM_BOSS_N, quiz.chapters.reduce((a, ch) => a + ch.qs.length, 0))
    return (
      <div className="game">
        {head(title, `${done} of ${quiz.chapters.length} chapters cleared${progress.boss ? ' · boss beaten' : ''}`)}
        <p className="tnote gintro">One level a chapter, in the order the course is written. {GM_LIVES} lives each - a third wrong answer restarts the chapter with the questions reshuffled. Clear them all and the final boss opens.</p>
        <div className="gmap">
          {quiz.chapters.map((ch, i) => {
            const cleared = !!progress.cleared[i], o = open(i)
            return (
              <button key={ch.name} className={`glevel${cleared ? ' cleared' : ''}${o ? '' : ' locked'}`} disabled={!o} onClick={() => startChapter(i)}>
                <span className="gnum">{i + 1}</span><b>{ch.name}</b><small>{ch.qs.length} question{ch.qs.length === 1 ? '' : 's'}</small>
                <span className="gstate">{cleared ? `cleared · ${progress.accuracy[i] ?? 0}%` : o ? 'ready' : 'locked'}</span>
              </button>
            )
          })}
          <button className={`glevel boss${progress.boss ? ' cleared' : ''}${allCleared ? '' : ' locked'}`} disabled={!allCleared} onClick={startBoss}>
            <span className="gnum">★</span><b>Final boss</b><small>{n} questions drawn from every chapter, {GM_BOSS_LIVES} lives</small>
            <span className="gstate">{progress.boss ? `beaten · ${progress.boss_accuracy ?? 0}%` : allCleared ? 'ready' : 'clear every chapter first'}</span>
          </button>
        </div>
      </div>
    )
  }

  const total = run.pool.length, at = Math.min(run.i, total - 1), d = run.pool[at]
  if (run.phase === 'failed' || run.phase === 'cleared') {
    const won = run.phase === 'cleared', acc = Math.round((run.right / total) * 100)
    return (
      <div className="game">
        {head(run.name, title)}
        <div className={`gover${won ? ' won' : ''}`}>
          <span className="gmark">{won ? '✓' : '✗'}</span>
          <b>{won ? (run.boss ? 'Boss beaten' : `${run.name} cleared`) : `${run.name} failed`}</b>
          <p>{won ? `${run.right} of ${total} right, ${acc}%. Longest run ${run.best}.` : 'Three wrong answers. The chapter restarts from zero, reshuffled.'}</p>
          {won && run.boss && <div className="gacc">{quiz.chapters.map((ch, i) => <span key={ch.name} className="chip">{ch.name} <b>{progress.accuracy[i] ?? 0}%</b></span>)}</div>}
          {run.missed.length > 0 && (
            <div className="gmissed"><b>Worth re-reading</b>
              {run.missed.map((m, i) => <div key={i} className="gmiss"><span>{m.stem}</span><em>{rightAnswer(m.q)}</em><cite>{m.ref}</cite></div>)}
            </div>
          )}
          <div className="gacts">
            {!won && <button className="btn" onClick={() => (run.boss ? startBoss() : startChapter(run.ci))}>Try it again</button>}
            <button className="btn ghost" onClick={() => setRun(null)}>Back to the chapters</button>
          </div>
        </div>
      </div>
    )
  }

  const fb = run.last, max = run.boss ? GM_BOSS_LIVES : GM_LIVES
  return (
    <div className="game">
      {head(run.name, title)}
      <div className="ghud">
        <span className="glives">{Array.from({ length: max }, (_, i) => <i key={i} className={i < run.lives ? 'on' : ''}>♥</i>)}</span>
        <span className="gstat">Question <b>{at + 1}</b> of {total}</span>
        <span className="gstat">Streak <b>{run.streak}</b></span>
        <span className="gsp" />
        <button className="satbtn" onClick={() => setRun(null)}>chapters</button>
      </div>
      <div className="gbar"><i style={{ width: `${Math.round((run.i / total) * 100)}%` }} /></div>
      <h4 className="gq">{d.stem}</h4>
      {d.q.blank ? (
        <div className="gblank">
          <input ref={input} className="ginput" autoComplete="off" placeholder="type your answer" value={fb ? String(fb.pick) : typed} disabled={!!fb} onChange={e => setTyped(e.target.value)} />
          {!fb && <button className="btn" onClick={() => answer(typed)}>Answer</button>}
        </div>
      ) : (
        <div className="gopts">
          {d.opts!.map((o, i) => {
            const cls = fb ? (i === d.c ? ' right' : i === fb.pick ? ' wrong' : '') : ''
            return (
              <button key={i} className={`gopt${cls}`} disabled={!!fb} onClick={() => answer(i)}>
                <kbd>{i + 1}</kbd><span>{o}</span>{fb && i === d.c ? <em>✓</em> : fb && i === fb.pick ? <em>✗</em> : null}
              </button>
            )
          })}
        </div>
      )}
      {fb ? (
        <div className={`gfb ${fb.ok ? 'right' : 'wrong'}`}>
          <b>{fb.ok ? '✓ Right' : '✗ Not quite'}</b>
          {!fb.ok && <span>{rightAnswer(d.q)}</span>}
          <p>{d.q.why}</p><cite>{d.ref}</cite>
          {!fb.ok && <button className="btn" onClick={next}>Next</button>}
        </div>
      ) : <p className="tnote gkey">{d.q.blank ? 'Type it and press Enter.' : `Press 1–${d.opts!.length} or click.`}</p>}
    </div>
  )
}
