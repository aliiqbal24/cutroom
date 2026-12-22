// All amounts are thousandths of a US dollar. Only price known 1080p modes.
// If Hedra changes the wording or adds a required field, retire the affected route.
export const origin = 'https://api.hedra.com/v3/models/'
export const ids = ['veo-3', 'kling-26-pro', 'vidu-q3', 'happy-wan']
export type Route = {
  key: string
  name: string
  id: string
  rate: number
  times: number[]
  aspects: string[]
  audio: boolean
  quality: string
  source: string
}
export type Catalog = { routes: Route[]; checked: number; issues: string[] }
interface Prop {
  enum?: unknown[]
  maxLength?: number
  max_file_size_bytes?: number
  oneOf?: { properties: { source: Prop } }[]
}
interface Spec {
  id: string
  price_description: string
  input_schema: { properties: Record<string, Prop>; required: string[] }
}
function modes(id: string) {
  switch (id) {
    case 'veo-3':
      return [
        ['standard', 'Veo 3'],
        ['fast', 'Veo 3 Fast'],
      ]
    case 'vidu-q3':
      return [
        ['standard', 'Vidu Q3'],
        ['turbo', 'Vidu Q3 Turbo'],
      ]
    case 'kling-26-pro':
      return [['', 'Kling 2.6 Pro']]
    case 'happy-wan':
      return [['', 'Happy Wan']]
    default:
      throw Error('Unknown model')
  }
}
export function readModel(expected: string, spec: Spec): Route[] {
  const {
    id,
    input_schema: { properties: p, required },
    price_description: source,
  } = spec
  const times = p.duration_ms.enum
    ?.filter(
      (v): v is number =>
        typeof v === 'number' && Number.isInteger(v) && v >= 1000 && v <= 60000 && v % 1000 === 0,
    )
    .sort((a, b) => a - b)
  const aspects = ['16:9', '9:16', '1:1'].filter((a) => p.aspect_ratio?.enum?.includes(a))
  if (
    expected !== id ||
    !p.resolution.enum?.includes('1080p') ||
    !aspects.length ||
    !times?.length ||
    !p.start_image.oneOf?.some((o) => o.properties.source.enum?.includes('url')) ||
    (p.start_image.max_file_size_bytes || 0) < 2000000 ||
    (p.prompt.maxLength || 0) < 1200 ||
    required.some((k) => !['resolution', 'aspect_ratio', 'prompt', 'duration_ms'].includes(k))
  )
    throw Error('Unsupported model contract')
  const patterns: Record<string, RegExp> = {
    'veo-3':
      /^Standard: 720p\/1080p [\d.]+¢\/second with audio, ([\d.]+)¢\/second without; Fast: 720p\/1080p [\d.]+¢\/second with audio, ([\d.]+)¢\/second without\.$/,
    'kling-26-pro': /^1080p [\d.]+¢\/second with audio, ([\d.]+)¢\/second without\.$/,
    'vidu-q3':
      /^Standard: 540p [\d.]+¢\/second, 720p\/1080p ([\d.]+)¢\/second; Turbo: 540p [\d.]+¢\/second, 720p\/1080p ([\d.]+)¢\/second\.$/,
    'happy-wan':
      /^Reference images: .*; Text\/Image: 480p [\d.]+¢\/second, 720p [\d.]+¢\/second, 1080p ([\d.]+)¢\/second\.$/,
  }
  const match = source.match(patterns[id])
  return modes(id).map(([quality, name], i) => {
    const rate = Number(match?.[1 + i]) * 10
    if (
      !Number.isSafeInteger(rate) ||
      rate <= 0 ||
      rate > 5000 ||
      (quality && !p.quality.enum?.includes(quality)) ||
      (!p.generate_audio && id !== 'vidu-q3')
    )
      throw Error('Unsupported pricing')
    return {
      id,
      key: id + (quality ? '/' + quality : ''),
      name,
      quality,
      rate,
      times,
      aspects,
      audio: Boolean(p.generate_audio),
      source,
    }
  })
}
export async function refresh(): Promise<Catalog> {
  const set = await Promise.allSettled(
    ids.map(async (id) => {
      const r = await fetch(origin + id)
      if (!r.ok) throw Error(String(r.status))
      return readModel(id, await r.json())
    }),
  )
  const routes = set.flatMap((s) => (s.status === 'fulfilled' ? s.value : []))
  const issues = ids.filter((_, i) => set[i].status === 'rejected')
  return { checked: Date.now(), routes, issues }
}
export function payload(r: Route, duration: number, prompt: string, aspect: string, url?: string) {
  if (
    !r.times.includes(duration) ||
    !r.aspects.includes(aspect) ||
    !prompt.trim() ||
    prompt.length > 1200
  )
    throw Error('Invalid shot')
  return {
    input: {
      prompt: prompt.trim(),
      duration_ms: duration,
      ...(!(url && r.id === 'vidu-q3') && { aspect_ratio: aspect }),
      resolution: '1080p',
      ...(r.quality && { quality: r.quality }),
      ...(r.audio && { generate_audio: false }),
      ...(url && { start_image: { source: 'url', url } }),
    },
  }
}
