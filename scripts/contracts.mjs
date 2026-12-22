import Ajv from 'ajv'
import { ids, origin, readModel, payload } from '../shared/hedra.ts'
const ajv = new Ajv({ strict: false, validateFormats: false })
let checked = 0
for (const id of ids) {
  const spec = await (await fetch(origin + id)).json()
  const ok = ajv.compile(spec.input_schema)
  for (const r of readModel(id, spec))
    for (const time of r.times)
      for (const aspect of r.aspects)
        for (const url of [undefined, 'https://example.org/frame.jpg']) {
          const { input } = payload(r, time, 'Slow tracking shot across two stars', aspect, url)
          if (!ok(input)) throw Error(JSON.stringify(ok.errors))
          checked++
        }
}
console.log(checked, 'inputs checked against live Hedra v3 model schemas. No jobs created.')
