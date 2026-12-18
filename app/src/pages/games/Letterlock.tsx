// Quasar · designed and built by Haze
import { useCallback, useEffect, useState } from 'react'
import { isWord, mark, randomWord, wordOfDay, type Mark } from '../../domain/letterlock'
import { todayYmd } from '../../domain/dates'
import { GameFrame, kbd, useBest } from './kit'

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const RANK: Record<Mark, number> = { out: 0, near: 1, hit: 2 }
type Mode = 'daily' | 'practice'
interface Saved { day: string; guesses: string[] }
const DAILY_KEY = 'quasar:letterlock:daily'

/* Mini-games › Letterlock. Crack the five-letter word in six tries: one shared word a day,
   or practice words. */
export function Letterlock() {
  const today = todayYmd()
  const [mode, setMode] = useState<Mode>('daily')
  const [answer, setAnswer] = useState(() => wordOfDay(today))
  const [guesses, setGuesses] = useState<string[]>(() => {
    try { const s = JSON.parse(localStorage.getItem(DAILY_KEY) ?? 'null') as Saved | null; return s?.day === today ? s.guesses : [] } catch { return [] }
  })
  const [typed, setTyped] = useState('')
  const [msg, setMsg] = useState('')
  const [shake, setShake] = useState(false)
  const [streak, submitStreak] = useBest('letterlock-streak')
  const [run, setRun] = useState(() => { try { return Number(localStorage.getItem('quasar:letterlock:run') ?? 0) } catch { return 0 } })

  const won = guesses.includes(answer)
  const over = won || guesses.length >= 6

  /* the daily puzzle is kept, so you can come back to it */
  useEffect(() => {
    if (mode === 'daily') try { localStorage.setItem(DAILY_KEY, JSON.stringify({ day: today, guesses })) } catch { /* fine */ }
  }, [guesses, mode, today])

  const flash = (m: string) => { setMsg(m); setShake(true); setTimeout(() => setShake(false), 380); setTimeout(() => setMsg(''), 1800) }

  const press = useCallback((k: string) => {
    if (over) return
    if (k === 'enter') {
      if (typed.length < 5) return flash('Five letters, please')
      if (!isWord(typed)) return flash('Not in the word list')
      if (guesses.includes(typed)) return flash('Already tried that one')
      const next = [...guesses, typed]
      setGuesses(next); setTyped('')
      if (typed === answer) {
        setMsg(['Genius!', 'Brilliant!', 'Great!', 'Nice!', 'Good!', 'Phew!'][next.length - 1])
        const r = run + 1; setRun(r); submitStreak(r)
        try { localStorage.setItem('quasar:letterlock:run', String(r)) } catch { /* fine */ }
      } else if (next.length >= 6) {
        setMsg(`The word was ${answer.toUpperCase()}`)
        setRun(0); try { localStorage.setItem('quasar:letterlock:run', '0') } catch { /* fine */ }
      }
    } else if (k === 'back') setTyped(t => t.slice(0, -1))
    else if (/^[a-z]$/.test(k) && typed.length < 5) setTyped(t => t + k)
  }, [over, typed, guesses, answer, run, submitStreak])

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof Element && e.target.closest('input, textarea, select'))) return
      if (e.key === 'Enter') press('enter')
      else if (e.key === 'Backspace') press('back')
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase())
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [press])

  function practice() {
    setMode('practice'); setAnswer(randomWord()); setGuesses([]); setTyped(''); setMsg('')
  }
  function daily() {
    setMode('daily'); setAnswer(wordOfDay(today)); setTyped(''); setMsg('')
    try { const s = JSON.parse(localStorage.getItem(DAILY_KEY) ?? 'null') as Saved | null; setGuesses(s?.day === today ? s.guesses : []) } catch { setGuesses([]) }
  }

  /* the best mark each letter has earned, for the keyboard */
  const keyMark: Record<string, Mark> = {}
  for (const g of guesses) mark(g, answer).forEach((m, i) => { const k = g[i]; if (!keyMark[k] || RANK[m] > RANK[keyMark[k]]) keyMark[k] = m })

  const rows = Array.from({ length: 6 }, (_, r) => {
    const g = guesses[r], current = r === guesses.length && !over
    const letters = (g ?? (current ? typed : '')).padEnd(5, ' ').split('')
    const marks = g ? mark(g, answer) : null
    return (
      <div key={r} className={`llrow${current && shake ? ' shake' : ''}`}>
        {letters.map((l, i) => (
          <div key={i} className={`tile${marks ? ` ${marks[i]}` : l.trim() ? ' filled' : ''}`} style={marks ? { animationDelay: `${i * 90}ms` } : undefined}
            aria-label={l.trim() ? `${l}${marks ? `, ${marks[i]}` : ''}` : 'empty'}>{l.trim()}</div>
        ))}
      </div>
    )
  })

  return (
    <GameFrame title="Letterlock" tagline="Crack the five-letter word in six tries." score={run} scoreLabel="Streak" best={streak}
      actions={<>
        <button className={`btn${mode === 'daily' ? '' : ' ghost'}`} onClick={daily}>Today's word</button>
        <button className={`btn${mode === 'practice' ? '' : ' ghost'}`} onClick={practice}>{mode === 'practice' && over ? 'Next word' : 'Practice'}</button>
      </>}
      help={<>
        <p>Type a word and press {kbd('Enter')}. Each letter then shows:</p>
        <ul><li><b style={{ color: 'var(--ok)' }}>green</b>: right letter, right place</li><li><b style={{ color: 'var(--miss)' }}>amber</b>: in the word, somewhere else</li><li><b>grey</b>: not in the word</li></ul>
        <p>Today's word is the same for everyone in the company. Practice gives you a fresh word whenever you like.</p>
      </>}>
      <div className="ll">
        <div className="llmsg" aria-live="polite">{msg || (mode === 'daily' ? `Today's word · ${today}` : 'Practice word')}</div>
        <div className="llgrid">{rows}</div>
        <div className="llkeys">
          {ROWS.map((r, i) => (
            <div key={r}>
              {i === 2 && <button className="wide" onClick={() => press('enter')}>Enter</button>}
              {r.split('').map(k => <button key={k} className={keyMark[k] ?? ''} onClick={() => press(k)}>{k}</button>)}
              {i === 2 && <button className="wide" onClick={() => press('back')} aria-label="Delete">⌫</button>}
            </div>
          ))}
        </div>
      </div>
    </GameFrame>
  )
}
