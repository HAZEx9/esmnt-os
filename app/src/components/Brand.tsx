// ESMNT OS · built on Quasar by Haze
import { useId, useSyncExternalStore } from 'react'
import { LOCKUP_WORD_D, LOCKUP_WORD_TRANSFORM, SYMBOL_D, SYMBOL_VIEWBOX, WORDMARK_D, WORDMARK_VIEWBOX } from '../brand/artwork'

const VIOLET = '#9D7BFF'

/* true when the person asked their device for less motion. The CSS turns every animation off by
   itself; this only keeps the orbiting sparks (SVG animateMotion, which CSS can't stop) out. */
const reduceQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
function useReducedMotion() {
  return useSyncExternalStore(
    cb => { reduceQuery?.addEventListener('change', cb); return () => reduceQuery?.removeEventListener('change', cb) },
    () => reduceQuery?.matches ?? false,
    () => false,
  )
}

/* Three electron orbits round the star, tilted like an atom. Each spark rides its orbit with
   animateMotion (it follows the ellipse exactly, in every browser, with no layout work). */
const ORBITS = [
  { tilt: -32, rx: 150, ry: 54, dur: 3.1, begin: 0 },
  { tilt: 30, rx: 150, ry: 54, dur: 3.9, begin: -1.3 },
  { tilt: 90, rx: 160, ry: 46, dur: 4.7, begin: -2.6 },
]
const orbitPath = (rx: number, ry: number) => `M${-rx} 0A${rx} ${ry} 0 1 1 ${rx} 0A${rx} ${ry} 0 1 1 ${-rx} 0Z`

type Play = '' | 'intro' | 'load' | 'swoosh' | 'live'

/* The ESMNT OS atom-star, in ESMNT violet. Motion comes from CSS (.bmark in mark.css), set by `play`:
   ''       still
   'intro'  the star draws itself as a violet line, fills, flashes, and the orbits sweep in
   'load'   the intro, then the sparks keep orbiting and the glow breathes until the app is ready
   'live'   still star with sparks orbiting (for a mark that sits on screen)
   'swoosh' one quick spin and flash
   onEnd fires when the intro or swoosh finishes. */
export function BrandMark({ className = '', play = '', onEnd }: { className?: string; play?: Play; onEnd?: () => void }) {
  return (
    <span className={`qmark bmark ${play} ${className}`} aria-hidden="true">
      <svg viewBox={SYMBOL_VIEWBOX} onAnimationEnd={e => { if ((e.target as Element).classList?.contains('bsym')) onEnd?.() }}>
        <StarParts play={play} />
      </svg>
    </span>
  )
}

/* The drawing inside a BrandMark, shared with the lockup (which nests it in its own svg). */
function StarParts({ play }: { play: Play }) {
  const still = useReducedMotion()
  const sparks = !still && (play === 'intro' || play === 'load' || play === 'live')
  return (
    <>
      <g className="borbits">
        {ORBITS.map((o, i) => (
          <g key={i} transform={`rotate(${o.tilt})`} className={`borbit o${i}`}>
            <path className="bring" d={orbitPath(o.rx, o.ry)} pathLength={1} fill="none" stroke={VIOLET} />
            {sparks && (
              <g className="bspark">
                <circle r="16" fill={VIOLET} opacity=".28" />
                <circle r="6.5" fill="#fff" />
                <animateMotion dur={`${o.dur}s`} begin={`${o.begin}s`} repeatCount="indefinite" path={orbitPath(o.rx, o.ry)} />
              </g>
            )}
          </g>
        ))}
      </g>
      <path className="bglow" d={SYMBOL_D} fill={VIOLET} />
      <g className="bstar">
        <circle r="170" fill="none" />
        <path className="bsym" d={SYMBOL_D} fill={VIOLET} />
        <path className="bdraw" d={SYMBOL_D} pathLength={1} fill="none" stroke={VIOLET} />
      </g>
    </>
  )
}

/* The ESMNT "E" mark, in the current text colour (letterheads). */
export function CompanyMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox={WORDMARK_VIEWBOX} aria-label="ESMNT" role="img">
      <path d={WORDMARK_D} fill="currentColor" />
    </svg>
  )
}

/* Where each letter of "ESMNT" sits in the lockup (x from, x to), so each can rise in on its own. */
const LETTERS: [number, number][] = [[380, 542], [542, 694], [694, 849], [849, 1001], [1001, 1160]]

/* The full ESMNT OS lockup: the atom-star, "ESMNT", a divider and a violet "OS", drawn to match the
   supplied artwork (1600 x 336). Text takes the current colour so it works on dark and light.
   play 'intro' builds it piece by piece: the star draws in, the letters rise one by one, the
   divider grows, "OS" writes itself, and a light sweeps across. symbol={false} leaves the star out
   (for when a big BrandMark sits above it). */
export function EsmntOsLockup({ className = '', play = '', symbol = true, onEnd }:
  { className?: string; play?: '' | 'intro'; symbol?: boolean; onEnd?: () => void }) {
  const id = useIdSafe()
  const x0 = symbol ? 0 : 380
  return (
    <span className={`oslock ${play} ${symbol ? '' : 'nosym'} ${className}`} role="img" aria-label="ESMNT OS">
      <svg viewBox={symbol ? '0 0 1600 336' : `${x0} 92 ${1600 - x0} 150`} onAnimationEnd={e => { if ((e.target as Element).classList?.contains('lshine')) onEnd?.() }}>
        <defs>
          {LETTERS.map(([a, b], i) => (
            <clipPath key={i} id={`${id}l${i}`} clipPathUnits="userSpaceOnUse"><rect x={a} y="90" width={b - a} height="160" /></clipPath>
          ))}
          <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="380" y="90" width="1240" height="160">
            <path d={LOCKUP_WORD_D} transform={LOCKUP_WORD_TRANSFORM} fill="#fff" />
            <path d="M1306.5 135.5h131v64h-131z M1596 135.5H1461v32h128.5v32H1454" fill="none" stroke="#fff" strokeWidth="13" />
          </mask>
          <linearGradient id={`${id}g`} x1="0" x2="1">
            <stop offset="0" stopColor="#B69CFF" stopOpacity="0" />
            <stop offset=".5" stopColor="#B69CFF" stopOpacity="1" />
            <stop offset=".62" stopColor="#E4DAFF" stopOpacity="1" />
            <stop offset="1" stopColor="#B69CFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        {symbol && (
          <svg className={`bmark ${play}`} x="2" y="3" width="304" height="330" viewBox={SYMBOL_VIEWBOX} overflow="visible">
            <StarParts play={play} />
          </svg>
        )}
        <g className="lword">
          {LETTERS.map((_, i) => (
            <g key={i} clipPath={`url(#${id}l${i})`}>
              <g className={`llet l${i}`}><path d={LOCKUP_WORD_D} transform={LOCKUP_WORD_TRANSFORM} fill="currentColor" /></g>
            </g>
          ))}
        </g>
        <rect className="ldiv" x="1219" y="101" width="7" height="133" rx="2" fill="currentColor" />
        <g className="los" fill="none" stroke={VIOLET} strokeWidth="13" strokeLinejoin="miter">
          <rect className="lo" x="1306.5" y="135.5" width="131" height="64" rx="3" pathLength={1} />
          <path className="ls" d="M1596 135.5H1461v32h128.5v32H1454" pathLength={1} />
        </g>
        <g mask={`url(#${id}m)`} className="lshinewrap">
          <rect className="lshine" x="200" y="124" width="260" height="88" fill={`url(#${id}g)`} />
        </g>
      </svg>
    </span>
  )
}

/* A stable id per lockup, so two lockups on one page keep their own clip paths. */
function useIdSafe() { return 'ol' + useId().replace(/[^a-zA-Z0-9]/g, '') }
