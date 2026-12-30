// Run on a private workshop export. Print only aggregate validation
// results and optional estimates for the supplied candidates.
import {readFile} from 'node:fs/promises'
import {readSchematic} from '../../schematics/format.js'
import {features,prepare,report} from './preferences.mjs'

const [source,...files]=process.argv.slice(2)
if (!source || files.length>2)
  throw Error('Usage: node dev/diffusion/rank-votes.mjs <private-votes.json> [a.json [b.json]]')
const rows=prepare(JSON.parse(await readFile(source,'utf8')))
const candidates=[]
for (const path of files) candidates.push(features(readSchematic(await readFile(path,'utf8')).blocks))
console.log(JSON.stringify(report(rows,candidates),null,2))
