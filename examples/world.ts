// ─────────────────────────────────────────────────────────────
// examples/world.ts — describing a world to a Will, and reading what it makes of it
// ─────────────────────────────────────────────────────────────
//
//   bun run examples/world.ts                              # no key
//   ANTHROPIC_API_KEY=sk-ant-… bun run examples/world.ts   # it thinks about what it is told
//
// A greenhouse says what is in it and what the Will is there. Every part of a description
// is optional: leave it all out and the Will finds its own way. Then things happen, named
// by the greenhouse's own ids, its place changes while it runs, and the greenhouse reads
// back what the Will holds, which is never only what it was told.
//
// Keyless, the mind perceives and keeps its place but does not reason, so `differs` stays
// empty. With a key it can find that a thing is not what the greenhouse said.
//
// Published package: import { Will } from '@mindot/will'.
// ─────────────────────────────────────────────────────────────

import { Will, setLogger } from '../src/index.ts'

setLogger({ debug: () => {}, info: () => {}, warn: () => {}, error: console.error })

const live  = !!process.env.ANTHROPIC_API_KEY
const sleep = ( ms: number ) => new Promise( r => setTimeout( r, ms ) )

const will = await Will.create({
  name:     'Fern',
  identity: { prompt: 'I am Fern. I am patient, and I notice small things.' },
  llm:      live ? 'anthropic' : 'mock',
  tickMs:   live ? 400 : 20,
  world: {
    context: 'A greenhouse on a hillside. It is cold at night, and people come to look round on Saturdays.',
    kinds: [
      { name: 'valve',    minds: false, description: 'opens at six every morning', relations: [ { name: 'feeds', to: 'bed' } ] },
      { name: 'bed',      minds: false },
      { name: 'gardener', minds: true },
    ],
    position: { as: 'keeper', where: 'the north house', answersFor: [ { what: 'the north beds', about: [ 'bed' ] } ], answersTo: [ 'Ines' ] },
  },
})
will.on('message', m => console.log(`\n🧠 Fern: "${ m.content }"\n`) )

// ── Things happen, named by the greenhouse's own ids ──────────

await will.sense({
  text: 'Bed 3 is dry again. The valve that feeds it was shut at six, and at seven.',
  from: 'ines', speaker: 'Ines', provenance: 'exafferent',
  about: [ { id: 'gh:bed-3', is: 'bed', name: 'bed 3' }, { id: 'gh:valve-1', is: 'valve', name: 'the main valve' } ],
})
await sleep( live ? 25_000 : 200 )

// ── What it makes of it all ───────────────────────────────────
//
// Read now: a thing it was only told the name of, and has nothing of its own about, fades.

const { things, relations, answersFor, differs } = will.world()
console.log('It knows:                ', things.map( t => `${ t.name ?? t.given?.[ 0 ] }${ t.told.length ? ` (a ${ t.told.map( k => k.name ).join(', ') }, it was told)` : '' }` ).join(', ') )
console.log('It found that:           ', relations.map( r => `${ r.about[ 0 ]?.name ?? 'it' } ${ r.relation } ${ r.about[ 1 ]?.name }` ).join(', ') || 'nothing yet')
console.log('It took on:              ', answersFor.map( a => a.statement ).join('; ') || 'nothing nobody gave it')
console.log('Where it found otherwise:', JSON.stringify( differs ) )

// ── Its place changes while it runs ───────────────────────────

will.describe({ position: { as: 'night keeper', where: 'the south house' } })
await sleep( live ? 15_000 : 200 )

const { told } = will.world()
console.log('It is now:               ', told.positions.map( p => `${ p.as } at ${ p.where }` ).join(', ') )
console.log('And is still told of:    ', told.kinds.map( k => k.name ).join(', ') )

await will.stop()
process.exit( 0 )
