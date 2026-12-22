import type { Route } from './hedra.ts'
export interface Shot {
  start: number
  prompt: string
  model: string
  locked: boolean
  takes: number
}
export interface Plan {
  name: string
  clip: string
  duration: number
  aspect: string
  budget: number
  shots: Shot[]
}
export const spans = [0, 3500, 5750, 8750, 10750, 14000, 17000]
export const sample: Plan = {
  name: 'The Last Broadcast',
  clip: 'broadcast',
  duration: 21500,
  aspect: '16:9',
  budget: 3500,
  shots: [
    'Slow push in. An orange radio robot in oversized headphones listens for a signal. Its amber eyes blink once. Cobalt light spills across a midnight relay station. Tactile miniature, shallow focus.',
    'Macro tracking shot across two brushed steel tape reels turning together. Copper reflections sweep over the polished hubs. Shallow focus, practical studio lighting.',
    'Hold on a backlit analog signal meter. The red needle springs right in two short pulses and one long pulse, then falls still. Warm amber glow, subtle camera drift.',
    'Extreme close-up of the listening robot. Two warm bars of light reflected in curved dark glass. Its eyes blink once and its head tilts in recognition. Cool rim lighting.',
    'Arc behind the orange operator’s headphones to reveal a second blue robot across the radio desk. Rack focus toward the far operator. Night shift in a miniature relay station.',
    'Intimate close-up. The little blue operator answers with a gentle head tilt. Ice-blue eyes shine in a glossy visor against a field of defocused relay lights.',
    'Dolly back from the pair of miniature robots sharing a single radio. They tilt their heads toward each other. Warm amber and glacial blue, a quiet moment of recognition.',
  ].map((prompt, i) => ({
    prompt,
    start: spans[i],
    model: 'veo-3/standard',
    locked: i === 0,
    takes: 1,
  })),
}
export const length = (p: Plan, i: number) =>
  (p.shots[i + 1]?.start ?? p.duration) - p.shots[i].start
export function validate(p: Plan) {
  if (
    typeof p.clip !== 'string' ||
    typeof p.name !== 'string' ||
    !Array.isArray(p.shots) ||
    !Number.isInteger(p.duration) ||
    p.duration > 120000 ||
    !p.name.trim() ||
    p.name.length > 80 ||
    !/^([a-f0-9]{64}|broadcast)$/.test(p.clip) ||
    !['16:9', '9:16', '1:1'].includes(p.aspect) ||
    (p.clip === 'broadcast' && (p.duration !== 21500 || p.aspect !== '16:9')) ||
    p.shots.length > 60 ||
    p.shots[0]?.start !== 0 ||
    !Number.isInteger(p.budget) ||
    p.budget < 0 ||
    p.budget > 9999990 ||
    p.shots.some(
      (s, i) =>
        typeof s.locked !== 'boolean' ||
        typeof s.prompt !== 'string' ||
        typeof s.model !== 'string' ||
        !Number.isInteger(s.start) ||
        length(p, i) < 200 ||
        s.prompt.length > 1200 ||
        !Number.isInteger(s.takes) ||
        s.takes < 1 ||
        s.takes > 9 ||
        !/^[a-z0-9/-]{1,50}$/.test(s.model),
    )
  )
    throw Error('Invalid plan')
}
export function options(p: Plan, i: number, routes: Route[]) {
  const s = p.shots[i],
    ms = length(p, i)
  return routes.flatMap((r) => {
    const time = r.times.find((t) => t >= ms)
    if (!time || !r.aspects.includes(p.aspect)) return []
    return [{ r, time, price: r.rate * (time / 1000) * s.takes, extra: (time - ms) * s.takes }]
  })
}
export function bill(p: Plan, routes: Route[]) {
  const rows = p.shots.map((s, i) => options(p, i, routes).find((o) => o.r.key === s.model))
  return {
    rows,
    total: rows.some((r) => !r) ? Infinity : rows.reduce((sum, r) => sum + r!.price, 0),
    extra: rows.reduce((sum, r) => sum + (r?.extra ?? 0), 0),
  }
}
export function bestDefault(aspect: string, duration: number, routes: Route[]) {
  return (
    routes.find((r) => r.aspects.includes(aspect) && r.times.at(-1)! >= duration)?.key ??
    'unavailable'
  )
}
// Keep one cheapest path for each count of changed shots. At equal spend,
// prefer less unused headroom, then stay in the same model family.
export function frontier(p: Plan, routes: Route[]) {
  type Path = { cost: number; extra: number; swaps: number; keys: string[] }
  let paths = new Map<number, Path>([[0, { cost: 0, extra: 0, swaps: 0, keys: [] }]])
  for (const [i, s] of p.shots.entries()) {
    const next = new Map<number, Path>()
    for (const { r, extra, price } of options(p, i, routes)) {
      const change = s.model !== r.key
      if (s.locked && change) continue
      for (const [n, prev] of paths) {
        const count = n + Number(change)
        const candidate = {
          cost: prev.cost + price,
          extra: prev.extra + extra,
          swaps: prev.swaps + Number(s.model.split('/')[0] !== r.id),
          keys: [...prev.keys, r.key],
        }
        const incumbent = next.get(count)
        if (
          !incumbent ||
          candidate.cost < incumbent.cost ||
          (candidate.cost === incumbent.cost &&
            (candidate.extra < incumbent.extra ||
              (candidate.extra === incumbent.extra && candidate.swaps < incumbent.swaps)))
        )
          next.set(count, candidate)
      }
    }
    paths = next
  }
  return [...paths].sort(([a], [b]) => a - b).map(([changes, path]) => ({ changes, ...path }))
}
export function apply(p: Plan, keys: string[]): Plan {
  return { ...p, shots: p.shots.map((s, i) => ({ ...s, model: keys[i] })) }
}
export function split(p: Plan, i: number, ms: number, routes: Route[]) {
  const shots = p.shots.slice(),
    s = shots[i]
  shots.splice(i + 1, 0, { ...s, start: ms })
  const out = { ...p, shots }
  for (const j of [i, i + 1])
    if (!s.locked && !options(out, j, routes).some((o) => o.r.key === s.model))
      shots[j] = { ...shots[j], model: bestDefault(p.aspect, length(out, j), routes) }
  validate(out)
  return out
}
