import { refresh } from '../shared/hedra.ts'
import { writeFile } from 'node:fs/promises'
const data = await refresh()
if (data.issues.length) throw Error('Check Hedra schema & pricing for ' + data.issues.join())
await writeFile('src/snapshot.json', JSON.stringify(data, null, 2) + '\n')
console.log(data.routes.map(({ key, rate }) => [key, rate]))
