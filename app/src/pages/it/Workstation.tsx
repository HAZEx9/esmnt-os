// Quasar · designed and built by Haze
import type { KeyboardEvent } from 'react'
import { isSingle, itemOf, type Desk } from '../../domain/floor'

/* A drawing of the desk from above. Each piece of kit is coloured by its status and can be
   tapped to move it on; a single-screen desk gets one wide monitor instead of two. */
export function Workstation({ desk, keys, flash, onCycle }: { desk: Desk; keys: string[]; flash: string; onCycle: (k: string) => void }) {
  const single = isSingle(desk)
  const g = (k: string, cls = '') => ({
    className: `item${cls ? ` ${cls}` : ''} s-${itemOf(desk, k).status}${flash === k ? ' flash' : ''}`,
    tabIndex: 0, role: 'button', 'aria-label': k,
    style: keys.includes(k) ? undefined : { display: 'none' },
    onClick: () => onCycle(k),
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCycle(k) } },
  })
  return (
    <div className="workstation">
      <svg id="ws" viewBox="0 0 300 250" role="img" aria-label="Workstation layout">
        <rect className="floor" x="0" y="0" width="300" height="250" rx="10" />
        <rect className="desk" x="34" y="44" width="232" height="114" rx="5" />
        <rect className="deskedge" x="34" y="152" width="232" height="6" rx="3" />
        <line className="wire" x1="58" y1="152" x2="40" y2="184" />
        <g {...g('PC power', 'power')}>
          <path className="hit" d="M44 110 C 28 108, 25 96, 25 72 L 25 26" />
          <path d="M44 110 C 28 108, 25 96, 25 72 L 25 26" />
          <rect x="17" y="34" width="16" height="13" rx="2" />
        </g>
        <g {...g('Screen 1 power', 'power')}>
          <path className="hit" d="M100 52 C 96 40, 92 34, 90 20" />
          <path d="M100 52 C 96 40, 92 34, 90 20" />
          <rect x="83" y="26" width="16" height="13" rx="2" />
        </g>
        <g {...g('Screen 2 power', 'power')}>
          <path className="hit" d="M212 52 C 216 40, 220 34, 222 20" />
          <path d="M212 52 C 216 40, 220 34, 222 20" />
          <rect x="214" y="26" width="16" height="13" rx="2" />
        </g>
        <g {...g('HDMI 1', 'back')}><path d={single ? 'M149 56 L175 56 L162 20 Z' : 'M107 54 L133 54 L120 20 Z'} /></g>
        <g {...g('HDMI 2', 'back')}><path d="M175 54 L201 54 L188 20 Z" /></g>
        <g {...g('Monitor 1')}>
          {single
            ? <><rect x="104" y="50" width="116" height="46" rx="3" /><rect className="detail" x="150" y="96" width="18" height="9" rx="2" /></>
            : <><rect x="98" y="50" width="58" height="42" rx="3" /><rect className="detail" x="118" y="92" width="18" height="9" rx="2" /></>}
        </g>
        <g {...g('Monitor 2')}>
          <rect x="162" y="50" width="58" height="42" rx="3" />
          <rect className="detail" x="182" y="92" width="18" height="9" rx="2" />
        </g>
        <g {...g('PC')}>
          <rect x="44" y="98" width="32" height="56" rx="3" />
          <rect className="detail" x="50" y="105" width="20" height="4" rx="2" />
          <rect className="detail" x="50" y="113" width="12" height="4" rx="2" />
        </g>
        <g {...g('Headset')}>
          <path d="M48 60 a20 20 0 0 1 40 0 v14 h-9 v-14 a11 11 0 0 0 -22 0 v14 h-9 z" />
          <rect className="detail" x="45" y="72" width="10" height="17" rx="4" />
          <rect className="detail" x="81" y="72" width="10" height="17" rx="4" />
        </g>
        <g {...g('Keyboard')}>
          <rect x="112" y="110" width="76" height="26" rx="3" />
          <rect className="detail" x="130" y="127" width="40" height="4" rx="2" />
        </g>
        <g {...g('Mouse pad')}><rect x="192" y="100" width="46" height="44" rx="4" /></g>
        <g {...g('Mouse')}><ellipse cx="215" cy="122" rx="11" ry="15" /></g>
        <g {...g('LAN cable')}>
          <rect x="20" y="176" width="28" height="34" rx="4" />
          <rect className="detail" x="28" y="184" width="12" height="9" rx="1" />
        </g>
        <g {...g('Chair')}>
          <path d="M118 172 h64 a10 10 0 0 1 10 10 v18 a10 10 0 0 1 -10 10 h-64 a10 10 0 0 1 -10 -10 v-18 a10 10 0 0 1 10 -10 z" />
          <rect className="detail" x="145" y="210" width="10" height="14" rx="2" />
          <ellipse className="detail" cx="150" cy="228" rx="26" ry="5" />
        </g>
      </svg>
      <p className="wshint">Tap an item to change its status.</p>
    </div>
  )
}
