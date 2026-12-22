import React, { useState, useMemo, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { ConvexClient } from 'convex/browser'
import { api } from '../convex/_generated/api'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownToLine,
  CirclePlay,
  Clapperboard,
  Copy,
  Film,
  FolderOpen,
  Info,
  Link2,
  LockKeyhole,
  LockKeyholeOpen,
  Maximize,
  Minus,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  ScanLine,
  Scissors,
  SlidersHorizontal,
  StepBack,
  StepForward,
  Undo2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'
import {
  bill,
  apply,
  frontier,
  options,
  sample,
  spans,
  length,
  split,
  validate,
  bestDefault,
  type Plan,
  type Shot,
} from '../shared/plan'
import { origin, refresh, type Catalog } from '../shared/hedra'
import snapshot from './snapshot.json'
import { fingerprint, thumbnails, scan } from './media'
import { pack } from './pack'
const client = import.meta.env.VITE_CONVEX_URL
  ? new ConvexClient(import.meta.env.VITE_CONVEX_URL)
  : null
const room = location.hash.match(/^#room=([a-f0-9]{48})$/)?.[1]
const simple = location.href.split(/[?#]/)[0]
const usd = (n: number) => (Number.isFinite(n) ? '$' + (n / 1000).toFixed(n % 10 ? 3 : 2) : '—')
const pad = (n: number) => String(n).padStart(2, '0')
const secs = (n: number) => +(n / 1000).toFixed(3) + 's'
const clock = (ms: number) =>
  pad(Math.floor(ms / 60000)) +
  ':' +
  pad(Math.floor(ms / 1000) % 60) +
  '.' +
  pad(Math.floor(ms / 10) % 100)
const film = './film/signal.mp4'
const originals = Object.fromEntries(spans.map((t, i) => [t, './film/' + i + '.webp']))
function restore() {
  try {
    const p: Plan = JSON.parse(localStorage.getItem('workspace') || 'null')
    validate(p)
    return p
  } catch {
    return sample
  }
}
function NumberField({ value, update }: { value: number; update: (v: number) => void }) {
  const [draft, set] = useState((value / 1000).toFixed(2))
  useEffect(() => set((value / 1000).toFixed(2)), [value])
  return (
    <label className="dollars" title="Click to change the budget in USD">
      $
      <input
        aria-label="Budget in USD"
        inputMode="decimal"
        style={{ width: Math.max(6, draft.length + 1) + 'ch' }}
        value={draft}
        onFocus={(e) => e.target.select()}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={() => {
          const n = Math.round(Number(draft) * 100) * 10
          if (draft.trim() && Number.isFinite(n) && n >= 0 && n <= 9999990) {
            set((n / 1000).toFixed(2))
            if (n !== value) update(n)
          } else set((value / 1000).toFixed(2))
        }}
      />
    </label>
  )
}
function Prompt({ text, update }: { text: string; update: (s: string) => void }) {
  const [v, set] = useState(text)
  useEffect(() => set(text), [text])
  return (
    <textarea
      value={v}
      maxLength={1200}
      aria-label="Direction"
      placeholder="Describe the motion, subject and lighting…"
      onChange={(e) => set(e.target.value)}
      onBlur={() => {
        if (v !== text) update(v)
      }}
    />
  )
}
function App() {
  const [p, setPlan] = useState<Plan>(room ? sample : restore),
    [catalog, cat] = useState<Catalog>(snapshot),
    [live, connect] = useState(false)
  const [direct, setDirect] = useState(false)
  const [src, setSrc] = useState(p.clip === 'broadcast' ? film : ''),
    [art, setArt] = useState<Record<number, string>>({})
  const [time, setTime] = useState(0),
    [playing, play] = useState(false),
    [muted, mute] = useState(false),
    [modal, show] = useState(new URLSearchParams(location.search).has('demo') ? 'demo' : ''),
    [notice, say] = useState(''),
    [working, busy] = useState(''),
    [progress, tick] = useState(0)
  const [waste, reveal] = useState(false),
    [preview, propose] = useState<number | null>(null)
  const [history, undo] = useState<Plan[]>([]),
    [future, redo] = useState<Plan[]>([]),
    [last, revision] = useState(''),
    [version, versioned] = useState(0),
    [error, fail] = useState(''),
    [zoom, magnify] = useState(1),
    [hover, enter] = useState(false)
  const video = useRef<HTMLVideoElement>(null),
    input = useRef<HTMLInputElement>(null),
    track = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null)
  const controller = useRef<AbortController | null>(null)
  const seq = useRef(0),
    saving = useRef(false),
    [saved, stored] = useState(true)
  const routes = catalog.routes,
    example = p.clip === 'broadcast',
    stale = Date.now() - catalog.checked > 7 * 86400000
  const i = Math.max(
      0,
      p.shots.findLastIndex((s) => s.start <= time),
    ),
    shot = p.shots[i],
    size = length(p, i),
    end = shot.start + size
  const { rows, total, extra } = bill(p, routes),
    row = rows[i],
    choices = options(p, i, routes),
    over = total > p.budget
  const paths = useMemo(() => frontier(p, routes), [p, routes])
  const limit = preview ?? p.budget
  const fit = paths.find((a) => a.cost <= limit),
    floor = paths.reduce((n, a) => Math.min(n, a.cost), Infinity)
  const changes =
    fit?.keys.map((k, j) => (k !== p.shots[j].model ? j : -1)).filter((j) => j >= 0) || []
  const blocked = p.shots.findIndex((s, j) => !rows[j] || !s.prompt.trim())
  function seek(t: number, pause = true) {
    const val = Math.max(0, Math.min(p.duration, Math.round(t)))
    if (video.current && src) {
      if (pause) video.current.pause()
      video.current.currentTime = val / 1000
    }
    setTime(val)
  }
  function skip(j: number) {
    seek(p.shots[Math.max(0, Math.min(j, p.shots.length - 1))].start)
  }
  function toggle() {
    const el = video.current
    if (el && src) {
      if (el.paused) {
        if (time >= p.duration) seek(0)
        el.play().catch(() => say('Cannot play this video. Try H.264 MP4.'))
      } else el.pause()
    }
  }
  function change(plan: Plan, event: string, mode = 'edit') {
    try {
      validate(plan)
    } catch {
      say('Keep each shot at least 0.2s and use up to 60 shots.')
      return
    }
    if (room) {
      if (!client || saving.current || !seq.current) {
        say('Waiting for the last room change. Try again.')
        return
      }
      saving.current = true
      const ver = seq.current
      client
        .mutation(api.rooms.save, { key: room, version: ver, plan, event })
        .then((ok) => {
          if (!ok)
            say('Another editor changed this plan. Their revision is shown. Retry your edit.')
        })
        .catch(() => {
          say('Cannot save. Reconnecting to the room…')
          setPlan(p)
        })
        .finally(() => (saving.current = false))
    }
    undo((a) => (mode === 'undo' ? a.slice(0, -1) : [...a.slice(-39), p]))
    redo((a) => (mode === 'undo' ? [...a, p] : mode === 'redo' ? a.slice(0, -1) : []))
    setPlan(plan)
    revision(event)
  }
  const back = () => {
    if (history.length) change(history.at(-1)!, 'Undid an edit', 'undo')
  }
  const forward = () => {
    if (future.length) change(future.at(-1)!, 'Reapplied an edit', 'redo')
  }
  function edit(patch: Partial<Shot>, event: string) {
    change(
      { ...p, shots: p.shots.map((s, j) => (i === j ? { ...s, ...patch } : s)) },
      event + ' · ' + pad(i + 1),
    )
  }
  function budget(b: number) {
    change({ ...p, budget: b }, 'Budget set to ' + usd(b))
  }
  const splitOK = p.shots.length < 60 && time - shot.start >= 200 && end - time >= 200
  function cut() {
    if (splitOK) change(split(p, i, time, routes), 'Split at ' + clock(time))
    else say('Seek inside a shot, at least 0.2s from either cut.')
  }
  function join() {
    const shots = p.shots.filter((_, j) => j !== i + 1),
      out = { ...p, shots }
    if (!shot.locked && !options(out, i, routes).some((x) => x.r.key === shot.model))
      shots[i] = { ...shot, model: bestDefault(p.aspect, length(out, i), routes) }
    change(out, 'Joined shots at ' + clock(end))
    show('')
  }
  function switchTo(plan: Plan, url: string) {
    setPlan(plan)
    setTime(0)
    if (video.current) {
      video.current.pause()
      video.current.currentTime = 0
    }
    setSrc(url)
    undo([])
    redo([])
    setArt({})
    revision('')
    show('')
    magnify(1)
  }
  function downloadPlan() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }),
    )
    a.download = 'Plan.cutroom'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 15000)
    show('')
  }
  async function analyze(file?: File) {
    if (!room && file?.name.endsWith('.cutroom')) {
      try {
        if (file.size > 512000) throw Error()
        const plan: Plan = JSON.parse(await file.text())
        validate(plan)
        switchTo(plan, plan.clip === 'broadcast' ? film : plan.clip === p.clip ? src : '')
        say('Plan opened')
      } catch {
        show('')
        say('This plan could not be opened. Check the file.')
      }
      return
    }
    if (room && src) return
    show('')
    tick(0)
    video.current?.pause()
    busy('Reading local video')
    const abort = (controller.current = new AbortController())
    const url = file ? URL.createObjectURL(file) : src
    try {
      const hash = file ? await fingerprint(file) : p.clip
      if (!src && file && p.clip === hash) {
        setSrc(url)
        return
      }
      if (room) throw Error('That file does not match this room’s video.')
      if (!url) throw Error('Attach your original video first.')
      busy('Finding hard cuts')
      const plan = await scan(
        url,
        file ? file.name.replace(/\.[^.]+$/, '') : p.name,
        hash,
        routes,
        tick,
        abort.signal,
      )
      if (
        plan.clip === 'broadcast' &&
        plan.shots.length === 7 &&
        plan.shots.every((s, j) => Math.abs(s.start - spans[j]) < 60)
      ) {
        plan.shots = sample.shots.map((s) => ({ ...s }))
      }
      switchTo(plan, url)
      say(plan.shots.length + ' shots found · Video stayed on this device')
    } catch (e) {
      if (file) URL.revokeObjectURL(url)
      if (!abort.signal.aborted) say((e as Error).message)
    } finally {
      busy('')
      controller.current = null
    }
  }
  async function share() {
    if (!client || !live) {
      say('Connect to Convex to start a room.')
      return
    }
    const key = Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
    show('')
    busy('Opening review room')
    tick(0)
    try {
      await client.mutation(api.rooms.create, { key, plan: p })
      sessionStorage.setItem('newRoom', key)
      location.hash = 'room=' + key
      location.reload()
    } catch {
      busy('')
      say('Room could not be created. Try later.')
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href)
      say('Edit link copied')
      show('')
    } catch {
      document.querySelector<HTMLInputElement>('#link')?.select()
      say('Select and copy the room link.')
    }
  }
  async function download() {
    show('')
    tick(0)
    busy('Packing shot references')
    try {
      const file = await pack(p, src, catalog, tick)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = 'Cutroom-' + p.name.replace(/[^a-z0-9-]/gi, '-') + '.zip'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10000)
      say('Hedra pack ready · No jobs submitted')
    } catch (e) {
      say((e as Error).message)
    } finally {
      busy('')
    }
  }
  useEffect(() => {
    if (live) return
    const timer = setTimeout(
      () => {
        refresh()
          .then((data) => {
            if (data.routes.length) {
              cat((old) => (old.checked > data.checked ? old : data))
              setDirect(true)
            }
          })
          .catch(() => {})
      },
      client ? 4800 : 0,
    )
    return () => clearTimeout(timer)
  }, [live])
  useEffect(() => {
    if (!client) {
      if (room) fail('Convex is unavailable.')
      return
    }
    const off = client.onUpdate(
      api.models.latest,
      {},
      (data) => {
        if (data) {
          cat(data)
          connect(true)
        }
      },
      () => connect(false),
    )
    if (!room) return off
    const off2 = client.onUpdate(
      api.rooms.open,
      { key: room },
      (data) => {
        if (!data) {
          fail('This room has expired or the link is invalid.')
          return
        }
        if (!seq.current) {
          setSrc(data.plan.clip === 'broadcast' ? film : '')
          if (sessionStorage.getItem('newRoom') === room) {
            show('share')
            sessionStorage.removeItem('newRoom')
          }
        } else if (!saving.current) {
          undo([])
          redo([])
          say('Room updated · ' + data.event)
        }
        seq.current = data.version
        versioned(data.version)
        setPlan(data.plan)
        revision(data.event)
      },
      () => fail('Could not join this room.'),
    )
    return () => {
      off()
      off2()
    }
  }, [])
  useEffect(() => {
    if (!room && location.search) window.history.replaceState(null, '', simple)
  }, [])
  useEffect(() => {
    if (!room)
      try {
        localStorage.setItem('workspace', JSON.stringify(p))
        stored(true)
      } catch {
        stored(false)
      }
  }, [p])
  useEffect(
    () => () => {
      if (src.startsWith('blob:')) URL.revokeObjectURL(src)
    },
    [src],
  )
  const starts = p.shots.map((s) => s.start).join(',')
  useEffect(() => {
    if (!src) return
    const missing = p.shots.map((s) => s.start).filter((t) => !(example && originals[t]) && !art[t])
    if (!missing.length) return
    const abort = new AbortController()
    thumbnails(src, missing, abort.signal)
      .then((m) => {
        if (!abort.signal.aborted) setArt((a) => ({ ...a, ...m }))
      })
      .catch(() => {})
    return () => abort.abort()
  }, [src, starts])
  useEffect(() => {
    let id = 0
    const frame = () => {
      if (video.current) setTime(Math.round(video.current.currentTime * 1000))
      id = requestAnimationFrame(frame)
    }
    if (playing) frame()
    return () => cancelAnimationFrame(id)
  }, [playing])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => say(''), 4200)
    return () => clearTimeout(id)
  }, [notice])
  useEffect(() => {
    propose(null)
    if (modal) {
      dialog.current?.showModal()
      video.current?.pause()
    } else dialog.current?.close()
  }, [modal])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || working || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName))
        return
      if (e.key === ' ') {
        if ((e.target as HTMLElement).matches('button:focus-visible')) return
        e.preventDefault()
        toggle()
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        e.shiftKey ? skip(i - 1) : seek(time - 42)
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        e.shiftKey ? skip(i + 1) : seek(time + 42)
      }
      if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) cut()
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        e.shiftKey ? forward() : back()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    const t = track.current
    if (!t) return
    const x = (time / p.duration) * t.scrollWidth
    if (x < t.scrollLeft || x > t.scrollLeft + t.clientWidth) t.scrollLeft = x - t.clientWidth * 0.3
  }, [i, zoom, Math.floor(time / 300), p.duration])
  const title = (
    {
      fit: 'Fit to budget',
      about: 'Cutroom',
      catalog: 'Hedra rate card',
      share: room ? 'Room link' : 'Share a plan',
      export: 'Export Hedra pack',
      open: 'Open a cut',
      join: 'Join these shots?',
      demo: 'Cutroom in 60 seconds',
    } as Record<string, string>
  )[modal]
  const img = (start: number) => (example && originals[start]) || art[start]
  if (room && (!version || error))
    return (
      <section className="loading">
        <h1>{error || 'Connecting to the room…'}</h1>
        <a href={simple} onClick={() => setTimeout(() => location.reload())}>
          Open local workspace
        </a>
      </section>
    )
  return (
    <div
      className="app"
      onDragOver={(e) => {
        e.preventDefault()
        if (!room && !working) enter(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) enter(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        enter(false)
        const file = e.dataTransfer.files[0]
        if (file && !working && !room) analyze(file)
      }}
    >
      <input
        hidden
        ref={input}
        type="file"
        accept="video/*,.cutroom"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) analyze(file)
          e.target.value = ''
        }}
      />
      <header>
        <div className="nav">
          <button className="logo" onClick={() => show('about')}>
            <img src="./mark.svg" alt="" />
            Cutroom
          </button>
          <span className="divider" />
          <span className="tagline">Plan your Hedra remake</span>
          <button className="subtle watch" aria-label="Watch demo" onClick={() => show('demo')}>
            <CirclePlay /> <span>Watch demo</span>
          </button>
          <div className="spacer" />
          {room ? (
            <a href={simple} onClick={() => setTimeout(() => location.reload())}>
              Exit room
            </a>
          ) : (
            <button className="subtle" aria-label="Open cut" onClick={() => show('open')}>
              <FolderOpen />
              <span>Open cut</span>
            </button>
          )}
          <button className="outline" onClick={() => show('share')}>
            <Users />
            {room ? 'Room' : 'Share'}
          </button>
          <button className="white" onClick={() => show('export')}>
            <ArrowDownToLine />
            Export <span className="wide">pack</span>
          </button>
        </div>
      </header>
      <main>
        <div className="project">
          <h1>{p.name}</h1>
          {example && <span className="tag">Sample</span>}
          <div className="spacer" />
          <span className="subtext status" title={last}>
            {room ? 'Live room · v' + version : !saved ? 'Storage unavailable' : 'Saved locally'}
          </span>
          <button title="Undo" onClick={back} disabled={!history.length}>
            <Undo2 />
          </button>
          <button title="Redo" onClick={forward} disabled={!future.length}>
            <Redo2 />
          </button>
        </div>
        <div className="deck">
          <section className="monitor panel">
            <div className="viewer">
              {src ? (
                <video
                  key={src}
                  ref={video}
                  preload="auto"
                  playsInline
                  muted={muted}
                  poster={example ? './film/poster.webp' : undefined}
                  src={src}
                  onClick={(e) => {
                    if (!e.currentTarget.controls) toggle()
                  }}
                  onSeeked={(e) => setTime(Math.round(e.currentTarget.currentTime * 1000))}
                  onPlay={() => play(true)}
                  onPause={() => play(false)}
                  onEnded={() => setTime(p.duration)}
                  onLoadedMetadata={(e) => {
                    if (time) e.currentTarget.currentTime = time / 1000
                  }}
                />
              ) : (
                <div className="attach">
                  <Film />
                  <h2>Media stays local</h2>
                  <p>Attach the same video to preview this plan.</p>
                  <button className="white" onClick={() => input.current?.click()}>
                    Attach source
                  </button>
                </div>
              )}
            </div>
            <div className="transport">
              <button title="Previous shot" onClick={() => skip(i - 1)} disabled={!i}>
                <StepBack />
              </button>
              <button
                className="play"
                title={playing ? 'Pause' : 'Play'}
                onClick={toggle}
                disabled={!src}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              <button
                title="Next shot"
                onClick={() => skip(i + 1)}
                disabled={i === p.shots.length - 1}
              >
                <StepForward />
              </button>
              <time>
                {clock(time)} <span>/ {clock(p.duration)}</span>
              </time>
              <input
                aria-label="Seek video"
                type="range"
                min={0}
                max={p.duration}
                value={time}
                onChange={(e) => seek(+e.target.value)}
                style={{ '--seek': (time / p.duration) * 100 + '%' } as React.CSSProperties}
              />
              <button title={muted ? 'Unmute' : 'Mute'} onClick={() => mute(!muted)}>
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
              <button
                title="Full screen"
                disabled={!src}
                onClick={() => {
                  const v = video.current
                  if (v) {
                    v.controls = true
                    v.onfullscreenchange = () => {
                      v.controls = !!document.fullscreenElement
                    }
                    v.requestFullscreen?.().catch(() => say('Full screen unavailable'))
                  }
                }}
              >
                <Maximize />
              </button>
            </div>
          </section>
          <aside>
            <section className="panel budget">
              <div className="line">
                <h2>Remake estimate</h2>
                <button className="source" onClick={() => show('catalog')}>
                  <b className={(live || direct) && !stale ? 'dot' : 'dot off'} />
                  Hedra v3
                  <Info />
                </button>
              </div>
              <div className="totals">
                <strong>{usd(total)}</strong>
                <span className="subtext">of</span>
                <NumberField value={p.budget} update={budget} />
              </div>
              <div className={'bar ' + (over ? 'over' : '')}>
                <div
                  style={{
                    width: (Math.min(total, p.budget) / Math.max(1, total, p.budget)) * 100 + '%',
                  }}
                />
              </div>
              <div className="line">
                <span className={'balance ' + (over ? 'warning' : '')}>
                  {Number.isFinite(total)
                    ? usd(Math.abs(total - p.budget)) + (over ? ' over' : ' left')
                    : 'Check shot lengths'}
                </span>
                <button className="lime" onClick={() => show('fit')}>
                  <SlidersHorizontal />
                  Fit to budget
                </button>
              </div>
            </section>
            <section className="panel inspector">
              <div className="line">
                <h2>Shot {pad(i + 1)}</h2>
                <span className="mono">{secs(size)}</span>
                <div className="spacer" />
                <button
                  className={'pin ' + (shot.locked ? 'active' : '')}
                  title="Prevent model changes during budget fitting"
                  onClick={() =>
                    edit({ locked: !shot.locked }, shot.locked ? 'Unlocked' : 'Locked')
                  }
                >
                  {shot.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
                  {shot.locked ? 'Locked' : 'Lock'}
                </button>
              </div>
              <div className="fields">
                <label>
                  Model
                  <select
                    aria-label="Model"
                    value={shot.model}
                    onChange={(e) => edit({ model: e.target.value }, 'Changed model')}
                  >
                    {!row && <option value={shot.model}>Unavailable</option>}
                    {choices.map((c) => (
                      <option key={c.r.key} value={c.r.key}>
                        {c.r.name} · {usd(c.price)}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  Takes
                  <div className="stepper">
                    <button
                      title="One less take"
                      disabled={shot.takes === 1}
                      onClick={() => edit({ takes: shot.takes - 1 }, 'Removed take')}
                    >
                      <Minus />
                    </button>
                    {shot.takes}
                    <button
                      title="One more take"
                      disabled={shot.takes === 9}
                      onClick={() => edit({ takes: shot.takes + 1 }, 'Added take')}
                    >
                      <Plus />
                    </button>
                  </div>
                </div>
              </div>
              <label className="director">
                Direction
                <Prompt
                  key={i + '-' + p.clip}
                  text={shot.prompt}
                  update={(prompt) => edit({ prompt }, 'Edited direction')}
                />
              </label>
              <div className="line summary">
                {row ? (
                  <>
                    <span>
                      {shot.takes > 1 ? shot.takes + ' × ' : ''}
                      {secs(row.time)} billed · {secs(row.extra)} unused
                    </span>
                    <b>{usd(row.price)}</b>
                  </>
                ) : (
                  <span className="warning">Split this shot or choose another model.</span>
                )}
              </div>
            </section>
          </aside>
        </div>
        <section className="panel sequence">
          <div className="line">
            <h2>Timeline</h2>
            <span className="subtext">{p.shots.length} shots</span>
            <div className="spacer" />
            <button
              title="Show how much of each generation gets trimmed"
              aria-pressed={waste}
              className={'tails ' + (waste ? 'on' : '')}
              onClick={() => reveal(!waste)}
            >
              <span />
              Unused {Number.isFinite(total) && secs(extra)}
            </button>
            <button onClick={cut} title="Split at playhead (S)" className="subtle">
              <Scissors />
              Split
            </button>
            <button
              onClick={() => show('join')}
              title="Join with next shot"
              disabled={i === p.shots.length - 1}
              className="subtle"
            >
              <Link2 />
              Join
            </button>
            <span className="divider" />
            <button title="Zoom out" disabled={zoom <= 1} onClick={() => magnify(zoom / 2)}>
              <ZoomOut />
            </button>
            <button title="Zoom in" disabled={zoom >= 8} onClick={() => magnify(zoom * 2)}>
              <ZoomIn />
            </button>
          </div>
          <div className="rail" ref={track}>
            <div
              className="strip"
              style={{
                width: zoom * 100 + '%',
                minWidth: Math.max(
                  730,
                  ...p.shots.map((_, j) => Math.min(18000, (p.duration * 92) / length(p, j))),
                ),
              }}
            >
              <div
                className="ruler"
                onClick={(e) =>
                  seek(
                    (p.duration * (e.clientX - e.currentTarget.getBoundingClientRect().left)) /
                      e.currentTarget.clientWidth,
                  )
                }
              >
                {Array.from({ length: Math.ceil(p.duration / 2000) }, (_, j) => (
                  <small key={j} style={{ left: ((j * 2000) / p.duration) * 100 + '%' }}>
                    {pad(j * 2)}s
                  </small>
                ))}
              </div>
              <div className="cuts">
                {p.shots.map((s, j) => (
                  <button
                    title={
                      'Shot ' +
                      pad(j + 1) +
                      ' · ' +
                      secs(length(p, j)) +
                      ' · ' +
                      (rows[j]?.r.name ?? 'Check model')
                    }
                    className={'shot ' + (i === j ? 'selected' : '')}
                    style={{ width: (length(p, j) * 100) / p.duration + '%' }}
                    key={s.start}
                    onClick={() => skip(j)}
                  >
                    <div
                      style={{
                        backgroundImage: img(s.start) ? 'url(' + img(s.start) + ')' : undefined,
                      }}
                    >
                      <em>
                        {pad(j + 1)} {s.locked && <LockKeyhole />}
                      </em>
                      {waste && rows[j] && (
                        <i style={{ width: 100 * (1 - length(p, j) / rows[j]!.time) + '%' }} />
                      )}
                    </div>
                    <span>
                      <small>
                        {waste && rows[j]
                          ? secs(rows[j]!.time) + ' gen'
                          : (rows[j]?.r.name ?? 'Split')}
                      </small>
                      <b>
                        {waste && rows[j] ? secs(rows[j]!.extra) : usd(rows[j]?.price ?? Infinity)}
                      </b>
                    </span>
                  </button>
                ))}
              </div>
              <div
                className="playhead"
                style={{ left: Math.min((time / p.duration) * 100, 99.96) + '%' }}
              />
            </div>
          </div>
        </section>
        <footer>
          <span>1080p · {p.aspect} · Original audio</span>
          <span>
            {waste
              ? 'Stripes show unused time per generation'
              : Number.isFinite(total)
                ? secs(p.duration) +
                  ' edit · ' +
                  secs(rows.reduce((n, x, j) => n + (x?.time ?? 0) * p.shots[j].takes, 0)) +
                  ' generated'
                : 'Unpriced shots'}
          </span>
          <div className="spacer" />
          <button onClick={() => show('about')}>
            How it works <Info />
          </button>
        </footer>
      </main>
      <dialog
        ref={dialog}
        onCancel={() => show('')}
        className={modal}
        onClick={(e) => {
          if (e.target === dialog.current) show('')
        }}
      >
        <article>
          <div className="line">
            <h2>{title}</h2>
            <button title="Close" onClick={() => show('')}>
              <X />
            </button>
          </div>
          {modal === 'demo' && (
            <video controls autoPlay playsInline poster="./cover.jpg" src="./demo.mp4">
              <track kind="captions" src="./demo.vtt" srcLang="en" label="English" />
            </video>
          )}
          {modal === 'about' && (
            <>
              <p>
                What would it cost to remake your edit with Hedra? Open a rough cut, protect the
                shots that matter, then fit the rest to a dollar limit.
              </p>
              <p>
                Hard cuts are detected in this browser. Check them by clicking the ruler, then split
                or join. Clips longer than the longest model run are divided into sections. Lock
                keeps the current model during fitting.
              </p>
              <p>
                Space plays. Arrow keys step about 42 ms. Shift + arrows jump between shots. S
                splits. Ctrl / ⌘ + Z undoes a change.
              </p>
              <p>
                <i>The Last Broadcast</i> is an original Blender film. All costs are estimates for
                recreating it. No jobs run here.
              </p>
              <a href="https://github.com/aliiqbal24/cutroom" target="_blank" rel="noreferrer">
                Source on GitHub <ArrowUpRight />
              </a>
            </>
          )}
          {modal === 'open' && (
            <>
              <p>
                Drop a video here or choose one below. Hard cut detection runs locally. Opening or
                rescanning replaces the current plan.
              </p>
              <button className="upload" onClick={() => input.current?.click()}>
                <Upload />
                Choose video or .cutroom plan
                <small>Up to 2 minutes · 240 MB · 16:9, 9:16 or square</small>
              </button>
              <div className="actions">
                <button className="outline" onClick={() => switchTo(sample, film)}>
                  <RotateCcw />
                  Reset sample
                </button>
                <button className="outline" disabled={!src} onClick={() => analyze()}>
                  <ScanLine />
                  Rescan cut
                </button>
              </div>
            </>
          )}
          {modal === 'share' &&
            (room ? (
              <>
                <p>
                  Anyone with this link can edit for seven days from creation. Edits appear live.
                  Viewers need the original file to preview custom footage.
                </p>
                <input
                  id="link"
                  readOnly
                  value={location.href}
                  onFocus={(e) => e.target.select()}
                />
                <div className="actions">
                  <button className="lime" onClick={copy}>
                    <Copy />
                    Copy link
                  </button>
                </div>
              </>
            ) : (
              <>
                {client && (
                  <>
                    <p>
                      Start a live copy of this plan. Convex stores the title, file fingerprint,
                      timing, directions, selections and budget for seven days. Your footage and
                      frames stay on this device.
                    </p>
                    <p>Anyone with the link can edit. Your local copy stays separate.</p>
                  </>
                )}
                <p>
                  Send a .cutroom file for independent edits. It includes prompts, timing, title,
                  fingerprint and settings. Open it via Open cut. Share the source video separately.
                </p>
                <div className="actions">
                  <button className={client ? 'outline' : 'lime'} onClick={downloadPlan}>
                    Save .cutroom
                  </button>
                  {client && (
                    <button className="lime" disabled={!live || !!working} onClick={share}>
                      {live ? 'Create room' : direct ? 'Rooms offline' : 'Connecting to Convex…'}
                      <ArrowRight />
                    </button>
                  )}
                </div>
              </>
            ))}
          {modal === 'join' && (
            <>
              <p>
                Combine shots {pad(i + 1)} and {pad(i + 2)} using the first shot’s settings and
                direction. The second shot’s settings will be removed. You can undo this edit.
              </p>
              <div className="actions">
                <button className="lime" onClick={join}>
                  Join shots
                </button>
              </div>
            </>
          )}
          {modal === 'catalog' && (
            <>
              <p>
                {live ? 'Convex sync' : direct ? 'Direct from Hedra' : 'Bundled snapshot'} ·{' '}
                {new Date(catalog.checked).toUTCString()}
              </p>
              {routes.map((r) => (
                <a
                  className="rate"
                  href={origin + r.id}
                  target="_blank"
                  rel="noreferrer"
                  key={r.key}
                >
                  <span>
                    {r.name}
                    <small>
                      {r.times.length > 4
                        ? secs(r.times[0]) + ' to ' + secs(r.times.at(-1)!)
                        : r.times.map(secs).join(' / ')}
                    </small>
                  </span>
                  <b>
                    {r.rate / 10}¢ / s <ArrowUpRight />
                  </b>
                </a>
              ))}
              <p>
                1080p USD estimates. Source audio is retained in the edit. Audio generation is
                disabled where available. Each take rounds up to the first supported length. Tap any
                model to inspect its Hedra schema.
              </p>
              {catalog.issues.length > 0 && (
                <p className="warning">Unavailable · {catalog.issues.join(', ')}</p>
              )}
              <a
                target="_blank"
                rel="noreferrer"
                href="https://www.hedra.com/docs/pages/developer/v3/billing"
              >
                Hedra billing guide <ArrowUpRight />
              </a>
            </>
          )}
          {modal === 'fit' && (
            <>
              <div className="line cap">
                Target spend <NumberField value={limit} update={propose} />
              </div>
              {Number.isFinite(floor) ? (
                <>
                  <input
                    className="slider"
                    type="range"
                    aria-label="Target spend"
                    min={Math.floor(floor / 10) * 10}
                    max={
                      Math.ceil(
                        Math.max(Number.isFinite(total) ? total : 0, floor * 1.5, limit) / 10,
                      ) * 10
                    }
                    step="10"
                    value={limit}
                    onChange={(e) => propose(+e.target.value)}
                  />
                  {fit ? (
                    <>
                      <div className="result">
                        {usd(total)}
                        <ArrowRight />
                        <strong>{usd(fit.cost)}</strong>
                      </div>
                      <p>
                        {fit.changes
                          ? 'Fewest model changes under budget, then lowest cost. Locked models and take counts stay put.'
                          : 'Already within budget. Lower the cap to try another mix.'}
                      </p>
                      {changes.map((j) => {
                        const opt = options(p, j, routes).find((o) => o.r.key === fit.keys[j])!
                        return (
                          <div key={j} className="swap">
                            <b>{pad(j + 1)}</b>
                            {img(p.shots[j].start) && <img alt="" src={img(p.shots[j].start)} />}
                            <span>
                              {rows[j]?.r.name ?? 'Unavailable'} <ArrowRight /> {opt.r.name}
                            </span>
                            <b>{usd(opt.price)}</b>
                          </div>
                        )
                      })}
                    </>
                  ) : (
                    <p className="warning">
                      The lowest possible estimate is {usd(floor)}. Raise the budget, unlock shots
                      or reduce takes.
                    </p>
                  )}
                  <div className="actions">
                    <button className="outline" onClick={() => propose(Math.ceil(floor / 10) * 10)}>
                      Minimum {usd(floor)}
                    </button>
                    {fit && (
                      <button
                        className="lime"
                        disabled={!changes.length && limit === p.budget}
                        onClick={() => {
                          change(
                            apply({ ...p, budget: limit }, fit.keys),
                            'Fitted to ' + usd(limit),
                          )
                          show('')
                          say('Plan updated · ' + usd(fit.cost) + ' estimated')
                        }}
                      >
                        {changes.length
                          ? 'Apply ' +
                            changes.length +
                            (changes.length === 1 ? ' change' : ' changes')
                          : 'Set budget'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p>
                  There’s no compatible plan. Check unavailable shots and locks. Split any overlong
                  shot.
                </p>
              )}
            </>
          )}
          {modal === 'export' && (
            <>
              <p>
                {p.shots.length} shots · {p.aspect} · 1080p · {usd(total)} estimate
              </p>
              <p>
                Includes {src ? 'reference frames, ' : ''}text-to-video requests, edit timings, trim
                lengths and an optional Node script to request official Hedra estimates. Frames can
                be attached separately for image-to-video.
              </p>
              <p className="accent">Local ZIP only. No uploads, generation or charges.</p>
              {stale ? (
                <p className="warning">
                  Rates are more than a week old. Reconnect to refresh before export.
                </p>
              ) : blocked >= 0 ? (
                <p className="warning">
                  Check the model and direction for shot {pad(blocked + 1)}.
                </p>
              ) : (
                <div className="actions">
                  <button className="lime" onClick={download}>
                    <ArrowDownToLine />
                    Download ZIP
                  </button>
                </div>
              )}
            </>
          )}
        </article>
      </dialog>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {(hover || working) && (
        <div className="veil">
          <section className="panel">
            <Clapperboard />
            <h2>{working || 'Drop to analyze a new cut'}</h2>
            {working && <progress value={progress} max="1" />}
            {controller.current && (
              <button onClick={() => controller.current?.abort()}>Cancel</button>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
