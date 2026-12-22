import { zipSync, strToU8 } from 'fflate'
import { bill, type Plan, length } from '../shared/plan'
import { payload, origin, type Catalog } from '../shared/hedra'
import { reader } from './media'
import utility from './preflight.mjs?raw'
export async function pack(p: Plan, src: string, catalog: Catalog, status: (n: number) => void) {
  const { rows, total } = bill(p, catalog.routes)
  if (!Number.isFinite(total) || p.shots.some((s) => !s.prompt.trim()))
    throw Error('Check shot lengths and prompts.')
  const json = (obj: unknown) => strToU8(JSON.stringify(obj, null, 2) + '\n')
  const files: Record<string, Uint8Array> = {}
  const list = [],
    csv = ['shot,in_ms,out_ms,model,quality,takes,generated_ms_each,trim_ms_each,estimated_usd']
  const decoder = src ? await reader(src) : null
  try {
    for (const [i, s] of p.shots.entries()) {
      const { r, time, price } = rows[i]!,
        shot = String(i + 1).padStart(2, '0')
      const body = payload(r, time, s.prompt, p.aspect)
      const frame = decoder ? 'frames/' + shot + '.jpg' : null
      if (decoder && frame) {
        const canvas = await decoder.frame(s.start + 12, p.aspect === '16:9' ? 1920 : 1080)
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.92),
        )
        if (!blob || blob.size > 2000000)
          throw Error('Could not encode reference frame for ' + shot)
        files['conditioned/' + shot + '.json'] = json(
          payload(r, time, s.prompt, p.aspect, 'https://replace.invalid/' + shot + '.jpg'),
        )
        files[frame] = new Uint8Array(await blob.arrayBuffer())
      }
      const duration = length(p, i)
      csv.push(
        [
          shot,
          s.start,
          s.start + duration,
          r.id,
          r.quality,
          s.takes,
          time,
          time - duration,
          (price / 1000).toFixed(3),
        ].join(','),
      )
      const request = 'requests/' + shot + '.json'
      files[request] = json(body)
      list.push({
        shot,
        in_ms: s.start,
        out_ms: s.start + duration,
        trim_end_ms: time - duration,
        takes: s.takes,
        estimate_usd: price / 1000,
        model: r.id,
        endpoint: origin + r.id,
        request,
        frame,
      })
      status((i + 1) / rows.length)
    }
  } finally {
    decoder?.close()
  }
  files['Plan.cutroom'] = json(p)
  files['plan.json'] = json({
    format: 1,
    title: p.name,
    rates_at: new Date(catalog.checked).toISOString(),
    budget_usd: p.budget / 1000,
    estimate_usd: total / 1000,
    shots: list,
  })
  files['edit.csv'] = strToU8(csv.join('\r\n') + '\r\n')
  files['preflight.mjs'] = strToU8(utility)
  files['README.txt'] = strToU8(`CUTROOM   /   Hedra v3 handoff

No generations have run. Catalog estimates in USD, including all requested takes.
Review each request. These are ready-to-estimate text-to-video inputs. To condition
on the reference stills, upload only frames you have rights to use to POST /v3/files
and replace the placeholder input.start_image.url in conditioned/NN.json with the
returned URL. These templates omit aspect_ratio for Vidu Q3 as required.
Re-estimate if you change anything. Keep API keys out of this folder.

1. Run node preflight.mjs with Node 22+ for an offline summary.
2. Optional: set HEDRA_API_KEY in your environment and run node preflight.mjs --estimate
   to send prompts to Hedra's estimate endpoint. This never sends frames or creates jobs.
3. Hand approved requests to the operator. One request per take. Model jobs cost money.
   Keep one result per shot. Trim the tail using edit.csv, lay the shot at in_ms,
   and carry over the original soundtrack. Times are milliseconds, out points exclusive.

https://www.hedra.com/docs/pages/developer/v3/model-jobs
https://www.hedra.com/docs/pages/developer/v3/billing
`)
  return new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' })
}
