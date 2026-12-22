import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, bill, frontier, apply, options, split, validate, length } from '../shared/plan.ts'
import { readModel, payload } from '../shared/hedra.ts'
import snapshot from '../src/snapshot.json' with { type: 'json' }
const { routes } = snapshot
test('release film at the recorded prices', () => {
  validate(sample)
  const { total, extra } = bill(sample, routes)
  assert.equal(total, 6000)
  assert.equal(extra, 8500)
  const pts = frontier(sample, routes)
  assert.equal(pts[4].cost, 3366)
  assert.equal(pts[4].keys[0], sample.shots[0].model)
  assert.equal(bill(apply(sample, pts[4].keys), routes).total, 3366)
  assert.equal(pts.at(-1).cost, 2305)
})
test('enumerate every permissible combination independently', () => {
  const optimal = new Map()
  let visited = 0
  function visit(i, n, cost) {
    if (i === sample.shots.length) {
      visited++
      optimal.set(n, Math.min(cost, optimal.get(n) ?? Infinity))
      return
    }
    for (const route of routes) {
      const s = sample.shots[i]
      if (s.locked && s.model !== route.key) continue
      const t = route.times.find((x) => x >= length(sample, i))
      if (t)
        visit(i + 1, n + Number(route.key !== s.model), cost + (route.rate * t * s.takes) / 1000)
    }
  }
  visit(0, 0, 0)
  assert.equal(visited, 6 ** 6)
  assert.deepEqual(
    frontier(sample, routes).map((x) => [x.changes, x.cost]),
    [...optimal.entries()].sort(([a], [b]) => a - b),
  )
})
test('one millisecond over the boundary changes all takes', () => {
  const p = structuredClone(sample)
  p.shots[0].takes = 3
  p.shots[1].start = 4000
  assert.equal(bill(p, routes).rows[0].price, 2400)
  p.shots[1].start++
  assert.equal(bill(p, routes).rows[0].price, 3600)
  assert.equal(bill(p, routes).rows[0].extra, 5997)
})
test('reject impossible shots, unsupported aspect and malformed inputs', () => {
  const p = { ...sample, shots: [sample.shots[0]] }
  assert.equal(frontier(p, routes).length, 0)
  assert.equal(bill(p, routes).total, Infinity)
  const square = { ...sample, aspect: '1:1' }
  assert.ok(!options(square, 0, routes).some((o) => o.r.id === 'veo-3'))
  assert.throws(() => validate({ ...sample, shots: [] }))
  assert.throws(() => validate({ ...sample, budget: NaN }))
  assert.throws(() => split(sample, 0, 5, routes))
  const s = split(sample, 0, 1234, routes)
  assert.equal(s.shots.length, 8)
  assert.equal(length(s, 1), 2266)
})
test('job inputs are per take and audio is opt-out where supported', () => {
  for (const route of routes) {
    const { input } = payload(route, route.times[0], ' turn ', '16:9')
    assert.equal(input.prompt, 'turn')
    assert.equal(input.generate_audio, route.audio ? false : undefined)
    assert.equal(input.quality, route.quality || undefined)
    assert.throws(() => payload(route, 900, '', '16:9'))
  }
})
test('pricing and contract drift close the route', () => {
  const spec = {
    id: 'veo-3',
    price_description: routes[0].source,
    input_schema: {
      required: ['prompt'],
      properties: {
        duration_ms: { enum: [4000, 8000] },
        resolution: { enum: ['1080p'] },
        aspect_ratio: { enum: ['16:9'] },
        start_image: {
          oneOf: [{ properties: { source: { enum: ['url'] } } }],
          max_file_size_bytes: 4000000,
        },
        prompt: { maxLength: 1500 },
        generate_audio: {},
        quality: { enum: ['standard', 'fast'] },
      },
    },
  }
  assert.equal(readModel(spec.id, spec)[0].rate, 200)
  assert.throws(() =>
    readModel(spec.id, { ...spec, price_description: spec.price_description + ' add fee' }),
  )
  spec.input_schema.required.push('new_required')
  assert.throws(() => readModel(spec.id, spec))
})
