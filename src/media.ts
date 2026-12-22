import { bestDefault, type Plan } from '../shared/plan'
import type { Route } from '../shared/hedra'
export async function fingerprint(file: File) {
  if (file.size > 240 * 1024 * 1024) throw Error('Choose a file smaller than 240 MB.')
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}
export function wait(v: HTMLVideoElement, event: string) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(fail, 12000)
    function clear() {
      clearTimeout(timer)
      v.removeEventListener(event, ok)
      v.removeEventListener('error', fail)
    }
    function fail() {
      clear()
      reject(Error('Video decode failed. Try an H.264 MP4.'))
    }
    function ok() {
      clear()
      resolve()
    }
    v.addEventListener(event, ok)
    v.addEventListener('error', fail)
  })
}
export async function reader(src: string) {
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  const ready = wait(v, 'loadeddata')
  v.src = src
  await ready
  const duration = Math.round(v.duration * 1000)
  if (!Number.isFinite(duration) || duration < 200 || duration > 120000)
    throw Error('Choose a clip between 0.2 seconds and 2 minutes.')
  const ratio = v.videoWidth / v.videoHeight
  const aspect = ['16:9', '9:16', '1:1'].find((s) => {
    const [w, h] = s.split(':').map(Number)
    return Math.abs((ratio * h) / w - 1) < 0.025
  })
  if (!aspect) throw Error('Use a 16:9, 9:16 or square source.')
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d', { willReadFrequently: true })!
  async function frame(ms: number, width: number) {
    if (canvas.width !== width || canvas.height !== Math.round(width / ratio)) {
      canvas.width = width
      canvas.height = Math.round(width / ratio)
    }
    if (ms !== v.currentTime * 1000) {
      const ready = wait(v, 'seeked')
      v.currentTime = ms / 1000
      await ready
    }
    c.drawImage(v, 0, 0, canvas.width, canvas.height)
    return canvas
  }
  const close = () => {
    v.removeAttribute('src')
    v.load()
  }
  return { duration, aspect, frame, close }
}
export async function thumbnails(src: string, starts: number[], signal: AbortSignal) {
  const r = await reader(src)
  try {
    const thumbnails: Record<number, string> = {}
    for (const t of starts) {
      if (signal.aborted) break
      thumbnails[t] = (await r.frame(t + 30, 300)).toDataURL('image/jpeg', 0.86)
    }
    return thumbnails
  } finally {
    r.close()
  }
}
function difference(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let sum = 0
  for (let i = 0; i < a.length; i += 4)
    sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
  return (sum * 4) / (3 * a.length)
}
export async function scan(
  src: string,
  name: string,
  clip: string,
  routes: Route[],
  progress: (n: number) => void,
  signal: AbortSignal,
): Promise<Plan> {
  const { frame, close, duration, aspect } = await reader(src)
  const grab = async (t: number) => {
    signal.throwIfAborted()
    const c = await frame(t, 48)
    return c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  }
  try {
    let decoded = null
    if (typeof VideoDecoder !== 'undefined') {
      try {
        const { sequential } = await import('./decode')
        decoded = await sequential(src, duration, progress, signal, difference)
      } catch {
        signal.throwIfAborted()
      }
    }
    const starts = decoded ?? [0]
    if (!decoded) {
      let prev = await grab(0),
        moving = 6
      const step = 160
      for (let t = step; t < duration - 80; t += step) {
        const next = await grab(t),
          d = difference(prev, next)
        if (d > Math.max(23, moving * 2.5)) {
          // Bisect to distinguish an edit from a smooth pan. Verify adjacent frames.
          let lo = t - step,
            hi = t,
            a = prev,
            b = next
          while (hi - lo > 1) {
            const mid = (lo + hi) >> 1,
              ref = await grab(mid)
            if (difference(ref, a) < difference(ref, b)) {
              lo = mid
              a = ref
            } else {
              hi = mid
              b = ref
            }
          }
          if (
            difference(a, b) > Math.max(21, d * 0.58) &&
            hi - starts.at(-1)! >= 200 &&
            duration - hi >= 200
          )
            starts.push(hi)
        }
        if (starts.length > 60) throw Error('More than 60 cuts. Choose a shorter sequence.')
        moving = moving * 0.8 + 0.2 * Math.min(22, d)
        prev = next
        progress(t / duration)
      }
    }
    if (starts.length > 60) throw Error('More than 60 cuts. Choose a shorter sequence.')
    // Divide long continuous takes at the maximum supported generation length.
    const max = Math.max(
      ...routes.filter((r) => r.aspects.includes(aspect)).map((r) => r.times.at(-1)!),
    )
    if (!(max > 0)) throw Error('No routes for this aspect ratio.')
    const cuts = starts.flatMap((start, i) => {
      const span = (starts[i + 1] ?? duration) - start,
        n = Math.ceil(span / max)
      return Array.from({ length: n }, (_, j) => start + Math.floor((j * span) / n))
    })
    if (cuts.length > 60) throw Error('Choose a shorter sequence.')
    return {
      name: name.slice(0, 80).trim() || 'Untitled cut',
      clip,
      duration,
      aspect,
      budget: 3500,
      shots: cuts.map((start, i) => ({
        start,
        takes: 1,
        locked: false,
        prompt:
          'Continue the opening frame in a single, unbroken shot. Preserve the subject, lighting, composition and visual style. Natural motion, steady camera.',
        model: bestDefault(aspect, (cuts[i + 1] ?? duration) - start, routes),
      })),
    }
  } finally {
    close()
  }
}
