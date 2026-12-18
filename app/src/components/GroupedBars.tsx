// Quasar · designed and built by Haze
import { useRef, useState } from 'react'
import { money } from '../domain/money'

/* Grouped bars on one axis, values in JOD. Colours are the validated categorical slots;
   values are on hover, and the ledger below each chart is the table view. */
export interface Series { name: string; colour: string; values: number[] }

function niceTop(max: number) {
  if (max <= 0) return 100
  const mag = 10 ** Math.floor(Math.log10(max))
  return (Math.ceil((max / mag) * 2) / 2) * mag
}

export function GroupedBars({ title, sub, labels, series }: { title: string; sub: string; labels: string[]; series: Series[] }) {
  const W = 520, H = 210, padL = 46, padR = 8, padT = 10, padB = 26
  const iw = W - padL - padR, ih = H - padT - padB
  const top = niceTop(Math.max(0, ...series.flatMap(s => s.values)))
  const gw = iw / labels.length, bw = Math.min(22, (gw - 10) / series.length - 2)
  const y = (v: number) => padT + ih - (v / top) * ih
  const box = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)

  return (
    <div className="vchart" ref={box} onMouseLeave={() => setTip(null)}>
      <h4>{title}</h4>
      <small className="csub">{sub}</small>
      <div className="clegend">{series.map(s => <span key={s.name}><i style={{ background: s.colour }} />{s.name}</span>)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {[0, 1, 2, 3, 4].map(t => {
          const gv = (top * t) / 4, gy = y(gv)
          return (
            <g key={t}>
              <line className="cgrid" x1={padL} y1={gy} x2={W - padR} y2={gy} />
              <text className="cax" x={padL - 6} y={gy + 3} textAnchor="end">{gv >= 1000 ? `${Math.round(gv / 1000)}k` : Math.round(gv)}</text>
            </g>
          )
        })}
        {labels.map((lab, gi) => {
          const gx = padL + gi * gw, groupW = series.length * (bw + 2) - 2, startX = gx + (gw - groupW) / 2
          return (
            <g key={lab + gi}>
              <text className="cax" x={gx + gw / 2} y={H - 8} textAnchor="middle">{lab}</text>
              {series.map((s, si) => {
                const v = s.values[gi] || 0
                if (v <= 0) return null
                const bh = Math.max(2, (v / top) * ih)
                return (
                  <rect key={s.name} className="cbar" x={startX + si * (bw + 2)} y={padT + ih - bh} width={bw} height={bh} fill={s.colour}
                    onMouseMove={e => {
                      const el = box.current!, r = el.getBoundingClientRect()
                      const k = el.offsetWidth ? r.width / el.offsetWidth : 1   // the page's zoom (styles/density.css): screen px per CSS px
                      const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k
                      setTip({ text: `${s.name} · ${lab} · ${money(v)}`, x: Math.min(el.offsetWidth - 150, Math.max(4, x + 10)), y: y - 34 })
                    }} />
                )
              })}
            </g>
          )
        })}
      </svg>
      <div className={`ctip${tip ? ' on' : ''}`} style={tip ? { left: tip.x, top: tip.y } : undefined}>{tip?.text}</div>
    </div>
  )
}
