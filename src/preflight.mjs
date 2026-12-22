// Standalone Node 22+ handoff. No job submission endpoint.
import { readFileSync } from 'node:fs'
const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'))
const plan = read('plan.json')
const live = process.argv.includes('--estimate')
const key = process.env.HEDRA_API_KEY
if (live && !key) throw Error('Set HEDRA_API_KEY to request estimates.')
for (const [i, s] of plan.shots.entries()) {
  const n = String(i + 1).padStart(2, '0')
  const body = read('requests/' + n + '.json')
  if (!['veo-3', 'kling-26-pro', 'vidu-q3', 'happy-wan'].includes(s.model))
    throw Error('Unexpected model')
  console.log(
    n,
    s.model,
    body.input.duration_ms + ' ms × ' + s.takes,
    '$' + s.estimate_usd.toFixed(3),
  )
  if (live) {
    const r = await fetch('https://api.hedra.com/v3/models/' + s.model + '/estimate', {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: 'Key ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!r.ok) throw Error('Estimate failed (' + r.status + ') at ' + n)
    console.log('Hedra estimate per take', await r.json())
  }
}
console.log(
  'Catalog plan: $' +
    plan.estimate_usd.toFixed(3) +
    ' / $' +
    plan.budget_usd.toFixed(2) +
    '. No jobs submitted.',
)
