// ─────────────────────────────────────────────────────────────
// tests/unit/helpers/whole.mind.ts
// ─────────────────────────────────────────────────────────────
/**
 * A whole assembled mind whose model answers as a test says, and the parts of the prompt
 * it was given. For tests that ask what a mind is shown of what it learned, through every
 * engine in between.
 */

import { assembleMind, type WillConfig } from '#stem/mind'
import { setCompletionSource, type LLMCompletionRecord } from '#core/completion.recorder'
import type { EntityInput } from '#core/types'
import type { ExecutiveOutputFull } from '#faculties/executive.engine/types'
import type { FocusSection } from '#faculties/executive.engine/prompt.factory'

export const someone = ( keid: string, over: Record<string, unknown> = {} ): EntityInput => ( {
  id: `ke-${ keid }`, type: 'known-entity',
  metadata: { keid, minds: true, familiarity: 0.6, encounterCount: 4, firstSeenTick: 0, lastSeenTick: 1, resolutionConfidence: 0.6, valence: 0, reliability: 0.5, ...over },
} )
export const alias = ( address: string, keid: string ): EntityInput =>
  ( { id: `kea-${ address }`, type: 'known-entity-alias', metadata: { aliasKeid: address, canonicalKeid: keid } } )

export const section = ( prompt: string, name: string ): string => {
  const at = prompt.search( new RegExp( `^## ${ name }\\b`, 'm') )
  return at < 0 ? '' : prompt.slice( at ).split( /\n\n(?=## )/ )[0]!
}
/** One person's entry: their line and what is under it. */
export const entryOf = ( people: string, name: string ): string =>
  people.split( /\n(?=- )/ ).find( e => e.startsWith(`- ${ name }`) ) ?? ''

/** A whole assembled mind, its model answering as `answers` says; `seen` is every prompt it was given. */
export function wholeMind( id: string, answers: ( asked: string ) => Partial<ExecutiveOutputFull>, entities: EntityInput[] = [], config: Partial<WillConfig> = {} ){
  const seen: string[] = []
  setCompletionSource( id, { nextCompletion: ( tick, systemPrompt, userMessage ) => {
    seen.push( userMessage )
    const { newBeliefs, knownEntityUpdates, actions } = answers( userMessage )
    const reasoning = [ 'I take stock of what I know.',
      newBeliefs         ? `[BELIEFS]\n${ JSON.stringify( { newBeliefs } ) }\n[/BELIEFS]` : '',
      knownEntityUpdates ? `[KNOWN_ENTITIES]\n${ JSON.stringify( { knownEntityUpdates } ) }\n[/KNOWN_ENTITIES]` : '' ].join('\n')
    return { tick, systemPrompt, userMessage, inputTok: 0, outputTok: 0,
      text: JSON.stringify( { actions: actions ?? [ { type: 'wait', reasoning: 'r', expectedOutcome: 'o' } ], reasoning, confidence: 0.6 } ) } as LLMCompletionRecord
  } } )
  const mind = assembleMind( id, {
    id, name: 'M', profile: null, identity: { prompt: 'probe', values: [ 'x' ], traits: {}, style: 'x' },
    anatomy: 'mind', persistentMemory: false, snapshotInterval: 999_999, tickIntervalMs: 0,
    randomSeed: 1, executiveInterval: 2, testMode: true, clock: { fixedDeltaMs: 1000, startTime: 0 }, ...config,
  } )
  mind.simulation.stateManager.applyCommands( { set: entities } )
  const talk = async ( content: string, over: Partial<FocusSection> = {} ) => {
    const { handle } = mind.cognition.executiveEngine.spawnFacet('conversation')
    handle!.setFocus( { title: 'Active Conversation', function: 'conversation', content, ...over } )
    await handle!.report( { type: 'message', payload: { content } } as never )
    return handle!
  }
  /** The executive's latest view. A whole mind asks its model for smaller things too. */
  const executive = () => seen.findLast( p => p.includes('## My Beliefs') && !/^## Current Focus — (Active Conversation|Deliberation)/m.test( p ) )!
  const facet     = ( content: string ) => seen.find( p => p.includes('## My Beliefs') && p.includes( content ) )!
  return { ...mind, seen, talk, executive, facet, held: () => mind.cognition.semanticIntegrator.getBeliefs() }
}
