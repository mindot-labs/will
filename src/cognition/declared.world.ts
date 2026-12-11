// ─────────────────────────────────────────────────────────────
// src/cognition/declared.world.ts — what the mind was TOLD of its world
// ─────────────────────────────────────────────────────────────
//
// A host may say how its world is: what the place is, what kinds of thing are in
// it, and what the mind is there (ONTOLOGY §4.5–§4.7). It is held here as it was
// said, in one entity this module alone writes.
//
// Told and found are never mixed. This writes no belief, no kind and no dossier,
// and nothing that writes those writes here, so a declaration can neither correct
// what the mind found nor be worn away by it. Where the two differ, both are read,
// side by side, as what they are.
//
// The place belongs to the host and not to the mind. On a resume or a wake the
// record is the one given by the host there now; what another one said is gone with
// it, as the name it called the mind by is.
//
// `tests/unit/told.and.found.test.ts` fails on a write of this entity anywhere else,
// and on any mention here of the types the mind's own findings are held in.
// ─────────────────────────────────────────────────────────────

import type { StateManager } from '#core/state.manager'
import { composeIdentityPrompt, mergeIdentity, readPersona, IDENTITY_ENTITY_ID } from '#cognition/identity.entity'
import { conceptIdOf, kindWord, oneLine } from '#cognition/social.identity'
import { DECLARED_WORLD_ID, DECLARED_WORLD_TYPE, NOTHING_DECLARED, positionsIn, readDeclared,
         type DeclaredWorld, type Position, type WorldDescription } from '#cognition/world.description'

// ── Saying it ─────────────────────────────────────────────────

/** `said` over `held`. Pure, so a host's two descriptions are put together the same way (a profile, and what is added to it). */
export function mergeWorld( held: DeclaredWorld, said: WorldDescription ): DeclaredWorld {
  const kinds = new Map( held.kinds.map( k => [ k.id, k ] ) )
  for( const { withdrawn, ...kind } of said.kinds ?? [] ){
    const id = conceptIdOf( kind.name )
    if( withdrawn ){ kinds.delete( id ); continue }
    const given = Object.fromEntries( Object.entries( kind ).filter( ( [, v ] ) => v !== undefined ) ) as typeof kind
    kinds.set( id, { ...kinds.get( id ), ...given, name: oneLine( kind.name ), id } )
  }

  const context = said.context === undefined ? held.context : said.context ?? undefined
  return {
    kinds:     [ ...kinds.values() ],
    positions: said.position === undefined ? held.positions : positionsIn( said.position ),
    ...( context?.trim() ? { context } : {} ),
  }
}

/** Where a position is held, as one word to compare by: the place, or what it is where nobody said which. */
export const placeOf = ( p: Position ): string => kindWord( p.where ?? p.as )

/** Whether the mind still holds `was`. What it answers for may have changed: it is that position still. */
const stillHeld = ( was: Position, now: readonly Position[] ): boolean =>
  now.some( p => kindWord( p.as ) === kindWord( was.as ) && placeOf( p ) === placeOf( was ) )

/**
 * Hold what a host says of its world. THE writer of the declared record.
 *
 * `whole`: this is all it says, as at creation, on a resume and on a wake. Without it, it
 * is merged over what was said before.
 *
 * `left` hears of each position it ends, in the mind's own words, for the mind to remember.
 */
export function declareWorld( store: StateManager, said: WorldDescription, o: { whole?: boolean; left?: ( words: string ) => void } = {} ): void {
  const entity = store.getEntity( DECLARED_WORLD_ID )
  const held   = readDeclared( new Map( entity ? [ [ DECLARED_WORLD_ID, entity ] ] : [] ) )
  const now    = mergeWorld( o.whole ? NOTHING_DECLARED : held, said )

  // A mind told nothing holds no record of having been.
  if( entity || now.context || now.kinds.length > 0 || now.positions.length > 0 )
    // Copied: what state holds is frozen, and a host's own object is not the mind's to freeze.
    store.setEntity({ id: DECLARED_WORLD_ID, type: DECLARED_WORLD_TYPE, metadata: structuredClone( now ) as unknown as Record<string, unknown> })

  // The context is read in the identity prompt, beneath who the mind is. Through that
  // entity's own writer, and recomposed from the persona it holds.
  const identity = store.getEntity( IDENTITY_ENTITY_ID )?.metadata
  if( identity )
    mergeIdentity( store, {
      environment: now.context ?? ( identity['environment'] === undefined ? undefined : ''),
      prompt:      composeIdentityPrompt( readPersona( identity ), now.context ),
    })
  leave( held.positions, now.positions, o.left )
}

/** Say each of `were` that is no longer held, once and in the mind's own words. */
export function leave( were: readonly Position[], now: readonly Position[], left?: ( words: string ) => void ): void {
  for( const was of were ) if( !stillHeld( was, now ) ) left?.( formerly( was ) )
}

/** A position that has ended, in the mind's own words. */
function formerly( was: Position ): string {
  const duties = ( was.answersFor ?? [] ).map( d => d.what )
  return `I used to be the ${ was.as }${ was.where ? ` at ${ was.where }` : '' }.${ duties.length > 0 ? ` I answered for ${ listing( duties ) }.` : '' }`
}

/** *a*, *a and b*, *a, b and c*. */
export const listing = ( words: readonly string[] ): string =>
  words.length < 2 ? words.join('') : `${ words.slice( 0, -1 ).join(', ') } and ${ words.at( -1 ) }`
