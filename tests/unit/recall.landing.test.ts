// ─────────────────────────────────────────────────────────────
// tests/unit/recall.landing.test.ts
// ─────────────────────────────────────────────────────────────
//
// What a recall does to memory, it does as it lands. The record chain holds the
// ORDER answers landed in, never how far apart they came, so two recalls must
// leave the same memory, and show the same one, whether they land in one step
// or far apart. Done an `await` later, the second one read the store before or
// after the first one's marks, and a replay could not know which.

import { describe, it, expect, afterEach } from 'vitest'
import { EpisodicConsolidator, type EpisodicMemory } from '#faculties/episodic.consolidator'
import { buildExecutiveContext, resolveRecall } from '#faculties/executive.engine/context'
import { setRecordTap, clearRecordTap } from '#core/record.tap'
import { setRecallSource, clearRecallSource, type RecallRecord } from '#core/recall.source'

const W     = 'landing-will'
const HITS  = [ { episodeId: 'e1', similarity: 0.9 }, { episodeId: 'e2', similarity: 0.8 } ]
const STATE = { tick: 9, entities: new Map(), metrics: new Map() } as never
const settle = () => new Promise<void>( r => setTimeout( r, 5 ) )
afterEach( () => { clearRecallSource( W ); clearRecordTap( W ) } )

function episode( id: string ): EpisodicMemory {
  return { id, content: { summary: id }, tick: 1, timestamp: 1, createdAt: 1, sourceType: 'percept', tags: [], emotionalTags: {},
    affectiveContext: { valence: 0, arousal: 0, dominance: 0 }, activationStrength: 0.5, retrievalCount: 0, lastRetrievedAt: null } as unknown as EpisodicMemory
}

/** Two of the same recall, asked at once and answered by hand, one after the other. */
async function land<T>( how: 'together' | 'apart', from: 'the index' | 'the record', recall: ( memory: EpisodicConsolidator ) => Promise<T> ){
  const answers: Array<() => void> = []
  const asked = <R>( value: R ) => new Promise<R>( r => answers.push( () => r( value ) ) )
  if( from === 'the record')
    setRecallSource( W, { nextRecall: query => asked( { query, limit: 10, hits: HITS } as RecallRecord ) } )
  const memory = new EpisodicConsolidator( { willId: W, vectorMemory: { search: () => asked( HITS ), index: async () => {}, delete: async () => {} } as never } )
  memory.restoreEpisodes( [ episode('e1'), episode('e2') ] )

  // What memory holds as each answer is chained: all the ones before it did.
  const marks: number[] = []
  setRecordTap( W, stream => { if( stream === 'recall') marks.push( memory.getAllEpisodes()[ 0 ]!.retrievalCount ) } )

  const both = [ recall( memory ), recall( memory ) ]
  await settle()
  expect( answers ).toHaveLength( 2 )
  answers[ 0 ]!()
  if( how === 'apart') await settle()
  answers[ 1 ]!()
  const shown = await Promise.all( both )
  expect( marks ).toEqual( [ 0, 1 ] )
  return { shown, left: memory.getAllEpisodes().map( e => [ e.id, e.retrievalCount, e.activationStrength ] ) }
}

const prompted = async ( memory: EpisodicConsolidator ) =>
  ( await buildExecutiveContext( STATE, { workingMemory: null, goalManager: null, episodicConsolidator: memory, semanticIntegrator: null } ) )
    .memories.map( m => [ m.id, m.relevance ] )

const searched = async ( memory: EpisodicConsolidator ) => {
  const [ page ] = await resolveRecall( [ { section: 'memories', page: 1, query: 'the door' } ], STATE,
    { workingMemory: null, episodicConsolidator: memory }, { memories: [] } as never ) as Array<{ memories?: { items: Array<{ id?: string; relevance: number }> } }>
  return page!.memories!.items.map( m => [ m.id, m.relevance ] )
}

describe('two recalls leave and show the same memory however far apart they land', () => {
  for( const [ what, recall ] of [ [ 'the memories of a prompt', prompted ], [ 'a search through them', searched ] ] as const )
    for( const from of [ 'the index', 'the record' ] as const )
      it( `${ what }, answered from ${ from }`, async () => {
        const apart = await land('apart', from, recall )
        // The second one saw what the first one's landing did.
        expect( apart.shown ).toEqual( [ [ [ 'e1', 0.5 ], [ 'e2', 0.5 ] ], [ [ 'e1', 0.51 ], [ 'e2', 0.51 ] ] ] )
        expect( await land('together', from, recall ) ).toEqual( apart )
      })
})
