// Quasar · designed and built by Haze
import { useEffect, useRef, useState } from 'react'
import { MAX_RECORDING, useRecordingUrl } from '../data/recruitment'
import { ask } from './Ask'
import { toast } from './Toast'

/** a stored recording: where it is and what it is, as kept on an application or a meeting */
export interface RecFile { recording_path: string | null; recording_name: string | null; recording_type: string | null; recording_size: number | null }

/* The recording: record it here from the microphone, or drop / pick a file; then play it,
   at 1x, 1.5x or 2x to get through a long interview faster, open it in a tab or download it. */
export function Recording({ file: iv, onUpload, onRemove, empty = 'Add the recording' }: {
  file: RecFile; onUpload: (f: File) => Promise<void>; onRemove: () => Promise<void>; empty?: string
}) {
  const url = useRecordingUrl(iv.recording_path)
  const [busy, setBusy] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const [recording, setRecording] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  async function take(file: File | undefined) {
    if (!file || busy) return
    setBusy(file.name)
    try { await onUpload(file); setRecording(false); toast('Recording saved') }
    catch (e) { toast((e as Error).message) }
    finally { setBusy(null); if (input.current) input.current.value = '' }
  }
  async function remove() {
    const v = await ask({ title: 'Remove the recording?', intro: `${iv.recording_name} is deleted for good.`, ok: 'Remove', fields: [] })
    if (v) onRemove().catch(e => toast(e.message))
  }

  const picker = <input ref={input} type="file" accept="audio/*,video/*" hidden onChange={e => take(e.target.files?.[0])} />
  if (busy) return <div className="rec uploading" role="status"><div className="recbar"><i /></div><span>Saving {busy}…</span></div>
  if (recording) return <Recorder onSave={take} onCancel={() => setRecording(false)} />
  if (!iv.recording_path) return (
    <div className={`rec drop${drag ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]) }}>
      {picker}
      <b>{empty}</b>
      <small className="muted">Record it here, or drop an audio or video file, up to {MAX_RECORDING / 1024 / 1024} MB.</small>
      <div className="recacts">
        {canRecord() && <button className="btn mini" onClick={() => setRecording(true)}><span className="recdot" aria-hidden="true" />Record</button>}
        <button className="btn mini ghost" onClick={() => input.current?.click()}>Choose a file</button>
      </div>
    </div>
  )
  const video = iv.recording_type?.startsWith('video/')
  return (
    <div className="rec">
      {picker}
      {url.data ? <Player src={url.data} video={!!video} />
        : url.error ? <p className="muted">{(url.error as Error).message}</p> : <div className="sk sk-line" style={{ height: 40 }} />}
      <div className="recmeta">
        <small className="muted">{iv.recording_name}{iv.recording_size ? ` · ${size(iv.recording_size)}` : ''}</small>
        <span style={{ flex: 1 }} />
        {url.data && <a className="btn mini ghost" href={url.data} target="_blank" rel="noreferrer">Open in new tab</a>}
        {url.data && <a className="btn mini ghost" href={url.data} download={iv.recording_name ?? 'recording'}>Download</a>}
        {canRecord() && <button className="btn mini ghost" onClick={() => setRecording(true)}>Record again</button>}
        <button className="btn mini ghost" onClick={() => input.current?.click()}>Replace</button>
        <button className="btn mini danger" onClick={remove}>Remove</button>
      </div>
    </div>
  )
}

/* Our own player, so it looks the same in every browser and matches the app: a blue play
   button, the recording's waveform (the played part in blue) that you click or drag to jump,
   the time, 10-second skips and 1x / 1.5x / 2x. The waveform is a slider for keyboards and
   screen readers: arrows move 5 seconds, Space plays. Videos show their picture above it. */
const WAVE_BARS = 72
const WAVE_MAX_BYTES = 30 * 1024 * 1024        // past this, decoding the whole file costs too much memory: a plain bar instead

export function Player({ src, video }: { src: string; video?: boolean }) {
  const el = useRef<HTMLMediaElement | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  const [dur, setDur] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [peaks, setPeaks] = useState<number[] | null>(null)
  const dragging = useRef(false)

  /* the waveform: the file decoded once, its loudness in WAVE_BARS slices */
  useEffect(() => {
    if (video) return
    let alive = true
    ;(async () => {
      try {
        const blob = await (await fetch(src)).blob()
        if (blob.size > WAVE_MAX_BYTES) return
        const ctx = new OfflineAudioContext(1, 1, 44100)
        const audio = await ctx.decodeAudioData(await blob.arrayBuffer())
        const data = audio.getChannelData(0), step = Math.max(1, Math.floor(data.length / WAVE_BARS))
        const out: number[] = []
        for (let b = 0; b < WAVE_BARS; b++) {
          let peak = 0
          for (let i = b * step; i < Math.min(data.length, (b + 1) * step); i += 16) peak = Math.max(peak, Math.abs(data[i]))
          out.push(peak)
        }
        const top = Math.max(.01, ...out)
        if (alive) { setPeaks(out.map(p => Math.max(.08, p / top))); setDur(d => (d > 0 ? d : audio.duration)) }   // a length even when the file does not say
      } catch { /* a format the browser cannot decode here: the plain bar will do */ }
    })()
    return () => { alive = false }
  }, [src, video])

  /* a smooth playhead while playing, rather than the coarse timeupdate */
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = () => { if (el.current && !dragging.current) setT(el.current.currentTime); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  /* Recordings made in a browser often report their length as Infinity. The waveform decode
     above supplies the real length; otherwise it is taken whenever the browser learns it.
     (Seeking far past the end to force it stalls playback, so that is not done.) */
  function onMeta(m: HTMLMediaElement) {
    m.playbackRate = speed
    if (Number.isFinite(m.duration)) setDur(m.duration)
  }

  const toggle = () => { const m = el.current; if (!m) return; if (m.paused) m.play().catch(() => {}); else m.pause() }
  const seek = (to: number) => { const m = el.current; if (!m || !dur) return; m.currentTime = Math.max(0, Math.min(dur, to)); setT(m.currentTime) }
  const setRate = (s: number) => { setSpeed(s); if (el.current) el.current.playbackRate = s }
  const at = (clientX: number) => { const b = track.current!.getBoundingClientRect(); return ((clientX - b.left) / b.width) * dur }
  const frac = dur ? Math.min(1, t / dur) : 0

  const media = {
    src, preload: 'metadata' as const,
    onLoadedMetadata: (e: { currentTarget: HTMLMediaElement }) => onMeta(e.currentTarget),
    onDurationChange: (e: { currentTarget: HTMLMediaElement }) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDur(d) },
    onPlay: () => setPlaying(true), onPause: () => setPlaying(false),
    onEnded: () => { setPlaying(false); setT(dur) },
    onTimeUpdate: (e: { currentTarget: HTMLMediaElement }) => { if (!playing && !dragging.current) setT(e.currentTarget.currentTime) },
  }

  return (
    <div className={`player${video ? ' video' : ''}`}>
      {video
        ? <video ref={v => { el.current = v }} {...media} onClick={toggle} playsInline />
        : <audio ref={a => { el.current = a }} {...media} />}
      <div className="pbar">
        <button className={`pplay${playing ? ' on' : ''}`} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
          {playing
            ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" /></svg>
            : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" /></svg>}
        </button>
        <div ref={track} className={`ptrack${peaks ? ' wave' : ''}`} role="slider" tabIndex={0}
          aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(t)} aria-valuetext={`${mmss(t)} of ${mmss(dur)}`}
          onPointerDown={e => { if (!dur) return; dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); seek(at(e.clientX)) }}
          onPointerMove={e => { if (dragging.current) seek(at(e.clientX)) }}
          onPointerUp={() => { dragging.current = false }} onPointerCancel={() => { dragging.current = false }}
          onKeyDown={e => {
            if (e.key === 'ArrowRight') { e.preventDefault(); seek(t + 5) }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); seek(t - 5) }
            else if (e.key === 'Home') { e.preventDefault(); seek(0) }
            else if (e.key === 'End') { e.preventDefault(); seek(dur) }
            else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle() }
          }}>
          {peaks
            ? peaks.map((p, i) => <i key={i} className={(i + .5) / peaks.length <= frac ? 'on' : ''} style={{ height: `${Math.round(p * 100)}%` }} />)
            : <><span className="pfill" style={{ transform: `scaleX(${frac})` }} /><span className="pknob" style={{ left: `${frac * 100}%` }} /></>}
        </div>
        <span className="ptime"><b>{mmss(t)}</b> / {dur ? mmss(dur) : '–:––'}</span>
      </div>
      <div className="pctl">
        <button className="iconbtn" onClick={() => seek(t - 10)} aria-label="Back 10 seconds" title="Back 10 seconds">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v3.4h3.4" /><text x="12" y="15.2">10</text></svg>
        </button>
        <button className="iconbtn" onClick={() => seek(t + 10)} aria-label="Forward 10 seconds" title="Forward 10 seconds">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v3.4h-3.4" /><text x="12" y="15.2">10</text></svg>
        </button>
        <span style={{ flex: 1 }} />
        <div className="speeds" role="radiogroup" aria-label="Playback speed">
          {[1, 1.5, 2].map(s => (
            <button key={s} role="radio" aria-checked={speed === s} className={speed === s ? 'on' : ''} onClick={() => setRate(s)}>{s}×</button>
          ))}
        </div>
      </div>
    </div>
  )
}

function mmss(s: number) {
  if (!Number.isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60), r = Math.floor(s % 60)
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

/* ---- recording from the microphone ---- */
const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
/* the first format this browser can record: Opus in WebM (Chrome, Edge, Firefox) or AAC in MP4 (Safari) */
const recFormat = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) ?? ''

type RecState = 'asking' | 'live' | 'paused' | 'review'

/* Ask for the microphone, record with a running clock and a level meter, then listen back
   before saving. Nothing leaves the device until Save. Closing the page with an unsaved
   take asks first. */
/* true while a take is being recorded or waiting to be saved; the panel asks before closing */
export const unsavedTake = { current: false }

function Recorder({ onSave, onCancel }: { onSave: (f: File) => void; onCancel: () => void }) {
  const [state, setState] = useState<RecState>('asking')
  const [secs, setSecs] = useState(0)
  const [level, setLevel] = useState(0)
  const [take, setTake] = useState<{ url: string; file: File } | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const audioCtx = useRef<AudioContext | null>(null)

  useEffect(() => { unsavedTake.current = state !== 'asking'; return () => { unsavedTake.current = false } }, [state])
  const release = () => {
    stream.current?.getTracks().forEach(t => t.stop()); stream.current = null
    audioCtx.current?.close().catch(() => {}); audioCtx.current = null
  }

  useEffect(() => {
    let alive = true
    let raf = 0
    ;(async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        if (!alive) { s.getTracks().forEach(t => t.stop()); return }
        stream.current = s
        /* the level meter: loudness of the last few milliseconds, 0 to 1 */
        const ctx = new AudioContext(); audioCtx.current = ctx
        await ctx.resume().catch(() => {})          // browsers start audio suspended; the Record click allows it
        const an = ctx.createAnalyser(); an.fftSize = 512
        ctx.createMediaStreamSource(s).connect(an)
        const buf = new Uint8Array(an.fftSize)
        const tick = () => {
          an.getByteTimeDomainData(buf)
          let peak = 0
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128))
          setLevel(Math.min(1, peak / 64))
          raf = requestAnimationFrame(tick)
        }
        tick()
        const type = recFormat()
        const m = new MediaRecorder(s, type ? { mimeType: type } : undefined)
        rec.current = m
        chunks.current = []
        m.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data) }
        m.onstop = () => {
          const kind = (m.mimeType || type || 'audio/webm').split(';')[0]
          const ext = kind.includes('mp4') ? 'm4a' : kind.includes('ogg') ? 'ogg' : 'webm'
          const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '')
          const file = new File(chunks.current, `interview-${stamp}.${ext}`, { type: kind })
          setTake({ url: URL.createObjectURL(file), file })
          setState('review')
          cancelAnimationFrame(raf)
          release()
        }
        m.start(1000)              // a chunk each second, so a long take is never held in one piece
        setState('live')
      } catch (e) {
        const name = (e as DOMException).name
        toast(name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this site in the browser, then try again.'
          : name === 'NotFoundError' ? 'No microphone found on this device.' : `Could not start recording: ${(e as Error).message}`)
        onCancel()
      }
    })()
    return () => { alive = false; cancelAnimationFrame(raf); if (rec.current?.state !== 'inactive') rec.current?.stop(); release() }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  /* the running clock, paused when the recording is */
  useEffect(() => {
    if (state !== 'live') return
    const t = setInterval(() => setSecs(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [state])

  /* an unsaved take is not lost to a stray reload */
  useEffect(() => {
    if (state === 'asking') return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [state])
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url) }, [take])

  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  if (state === 'asking') return <div className="rec recorder" role="status"><span className="muted">Asking for the microphone…</span></div>
  if (state === 'review' && take) return (
    <div className="rec recorder">
      <div className="rechead"><b>Listen back</b><small className="muted">{size(take.file.size)} · not saved yet</small></div>
      <Player src={take.url} />
      <div className="recacts">
        <button className="btn mini" onClick={() => onSave(take.file)}>Save recording</button>
        <button className="btn mini ghost" onClick={async () => {
          const v = await ask({ title: 'Discard this take?', intro: 'It has not been saved.', ok: 'Discard', fields: [] })
          if (v) onCancel()
        }}>Discard</button>
      </div>
    </div>
  )
  return (
    <div className={`rec recorder ${state}`}>
      <div className="rechead">
        <span className="recdot live" aria-hidden="true" />
        <b aria-live="polite">{state === 'paused' ? 'Paused' : 'Recording'}</b>
        <span className="recclock" role="timer" aria-label={`${clock} recorded`}>{clock}</span>
      </div>
      <div className="meter" aria-hidden="true"><i style={{ transform: `scaleX(${state === 'paused' ? 0 : Math.max(.02, level)})` }} /></div>
      <small className="muted">Tell the candidate they are being recorded before you start.</small>
      <div className="recacts">
        {state === 'live'
          ? <button className="btn mini ghost" onClick={() => { rec.current?.pause(); setState('paused') }}>Pause</button>
          : <button className="btn mini ghost" onClick={() => { rec.current?.resume(); setState('live') }}>Resume</button>}
        <button className="btn mini" onClick={() => rec.current?.stop()}>Stop</button>
      </div>
    </div>
  )
}

export function size(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
