// ─────────────────────────────────────────────────────────────
// src/cognition/my.place.ts — what is mine to look after here
// ─────────────────────────────────────────────────────────────
//
// The mind's position, read (ONTOLOGY §4.6). It has two halves and neither is ever
// written over the other: what it was TOLD it answers for, which is the host's
// declaration, and what it FOUND it answers for, which is a belief joining it to the
// thing by one relation the engine reads, `answer for`.
//
// Three faculties read it: attention leans toward what is mine, the prompt says it, and
// so the cycle that wakes a mind with no goals has it in view. This writes nothing, and
// nothing that decides what the mind MAY do reads it.
//
// What was found, was found somewhere. Each such belief is marked with the place it was
// found in, and counts while the mind is there. Elsewhere it stays what it is, a thing
// the mind knows, until it is found there too.
// ─────────────────────────────────────────────────────────────

import type { ReadonlySimulationState } from '#core/types'
import { readEffectiveParams } from '#cognition/persona.prior'
import { placeOf } from '#cognition/declared.world'
import { readDeclared, type Position } from '#cognition/world.description'
import { callsOf, conceptIdOf, DOSSIER_TYPE, isConceptId, kindsOf, readAliases, readVouched, SELF_ID, subjectResolverOf } from '#cognition/social.identity'
import { ANSWERS_FOR } from '#faculties/semantic.engine/types'
import { aboutOf } from '#senses/about'

type Entities = ReadonlySimulationState['entities']

/**
 * How far what I answer for pulls my attention, from 0 (not at all) to 1. Measured: the
 * most it can be while a strong stranger is still noticed nine times in ten in the hardest
 * stream tried (ONTOLOGY §8.2). A Will's own is `positionLean` in `engine-config-attention`.
 */
export const POSITION_LEAN = 0.4

const FOUND_AT = 'found-at:'

/**
 * The mark a belief that I answer for something carries: where I was when I
 * found it. Found while I held no position, it was found nowhere in particular, and that is a
 * mark too: it counts wherever I am, and still does once I find it again somewhere.
 */
export const foundHere = ( positions: readonly Position[] ): string[] =>
  positions.length === 0 ? [ FOUND_AT ] : [ ...new Set( positions.map( p => `${ FOUND_AT }${ placeOf( p ) }` ) ) ]

/** One thing I answer for. */
export interface Mine {
  /** In words: the host's, or the belief's own sentence. */
  what:     string
  /** What that is: anchors, kinds, and whatever the host called one I have not met. */
  ids:      string[]
  /** How sure I am of it. What I was told, I was told. */
  sure:     number
  /** The belief it is, where I found it and nobody told me. */
  foundAs?: string
}

/** What I answer for, told first and then found, the surest first. */
export function whatIsMine( entities: Entities ): Mine[] {
  const { positions } = readDeclared( entities )
  const here  = new Set( foundHere( positions ) )
  const found = [ ...entities.values() ].filter( e => e.type === 'belief' && answersFor( e.metadata, here ) )
  const told  = positions.flatMap( p => p.answersFor ?? [] )
  if( found.length === 0 && told.length === 0 ) return []

  const who   = subjectResolverOf( entities as never )
  // One not met yet, or a kind nobody has spoken of, is meant by its word all the same.
  const meant = ( ref: string ): string[] => { const id = who( ref ); return id ? [ id ] : [ ref.trim(), conceptIdOf( ref ) ] }
  return [
    ...told.map( d => ( { what: d.what, ids: ( d.about ?? [ d.what ] ).flatMap( meant ), sure: 1 } ) ),
    ...found.map( e => ( {
      what:    e.metadata!['statement'] as string,
      ids:     ( e.metadata!['about'] as string[] ).slice( 1 ).flatMap( meant ),
      sure:    ( e.metadata!['confidence'] as number ) ?? 0,
      foundAs: e.id,
    } ) ).sort( ( a, b ) => b.sure - a.sure || ( a.foundAs < b.foundAs ? -1 : 1 ) ),
  ]
}

/** Whether a belief says that I answer for something, and was found where I am. */
function answersFor( belief: Record<string, unknown> | undefined, here: ReadonlySet<string> ): boolean {
  // Without `lastUpdatedAt` it is a copy on its way to being held (semantic.engine/integrator).
  if( belief?.['relation'] !== ANSWERS_FOR || belief['lastUpdatedAt'] === undefined ) return false
  const about = belief['about']
  if( !Array.isArray( about ) || about.length < 2 || about[ 0 ] !== SELF_ID ) return false
  const at = ( Array.isArray( belief['tags'] ) ? belief['tags'] as string[] : [] ).filter( t => t.startsWith( FOUND_AT ) )
  return at.length === 0 || at.includes( FOUND_AT ) || at.some( t => here.has( t ) )
}

/**
 * How much a percept weighs to me: the salience it was sent with, and more where it is
 * about something I answer for, or something of a kind I do.
 *
 * `s + lean · sure · s · (1 − s)`. Nothing that weighed nothing begins to weigh, nothing
 * passes 1, and what already fills my attention is moved the least. Read where I choose
 * what to notice. What may INTERRUPT me reads the number as it was sent: a position is no
 * reason to be startled.
 */
export function leaning( state: ReadonlySimulationState ): ( percept: Record<string, unknown> | undefined ) => number {
  const sent = ( p: Record<string, unknown> | undefined ): number => typeof p?.['salience'] === 'number' ? p['salience'] : 0

  const lean = readEffectiveParams( state, 'engine-config-attention')['positionLean'] ?? POSITION_LEAN
  const mine = new Map<string, number>()
  if( lean > 0 )
    for( const { ids, sure } of whatIsMine( state.entities ) )
      for( const id of ids ) mine.set( id, Math.max( mine.get( id ) ?? 0, sure ) )
  if( mine.size === 0 ) return sent

  const who     = subjectResolverOf( state.entities as never )
  const aliases = readAliases( state.entities as never )
  const kinds   = new Map( [ ...state.entities.values() ].flatMap( e => e.type !== DOSSIER_TYPE ? [] :
    [ [ e.metadata?.['keid'] as string, kindsOf( { is: e.metadata?.['is'] as Array<{ concept: string }> | undefined, vouched: readVouched( e.metadata ) }, aliases ) ] as const ] ) )

  const sureOf = ( ref: unknown ): number => {
    if( typeof ref !== 'string' || !ref ) return 0
    const id = who( ref ) ?? ref
    return Math.max( 0, ...[ id, ...( kinds.get( id ) ?? [] ) ].map( x => mine.get( x ) ?? 0 ) )
  }
  return p => {
    const s = sent( p )
    if( s <= 0 || s >= 1 ) return s
    const sure = Math.max( 0, sureOf( p?.['entityId'] ), ...( aboutOf( p ) ?? [] ).flatMap( a => [ sureOf( a.id ), a.is ? sureOf( conceptIdOf( a.is ) ) : 0 ] ) )
    return s + lean * sure * s * ( 1 - s )
  }
}

/** My place as the prompt says it. */
export interface Place {
  positions: Array<{
    as:         string
    where?:     string
    answersFor: Array<{ what: string; names: string[] }>
    answersTo:  string[]
  }>
  /** What I found I answer for, that nobody told me, each by the belief it is. */
  found:     Array<{ id: string; statement: string; confidence: number }>
}

/** Most found duties `## My Place Here` shows. The rest stand among my beliefs, where they are counted. */
const FOUND_SHOWN = 12

/** My place here, with everyone and everything in it called as I call them. Nothing, where I have none. */
export function placeHeld( entities: Entities ): Place | undefined {
  const { positions, kinds } = readDeclared( entities )
  const found = whatIsMine( entities ).filter( m => m.foundAs )
  if( positions.length === 0 && found.length === 0 ) return undefined

  const who   = subjectResolverOf( entities as never )
  const calls = callsOf( entities as never )
  const words = new Map( kinds.map( k => [ k.id, k.name ] ) )
  const call  = ( ref: string ): string => {
    const id = who( ref )
    if( !id ) return ref
    return isConceptId( id ) ? ( entities.get( id )?.metadata?.['name'] as string | undefined ) ?? words.get( id ) ?? ref : calls.get( id ) ?? ref
  }
  return {
    positions: positions.map( p => ( {
      as:         p.as,
      ...( p.where ? { where: p.where } : {} ),
      answersFor: ( p.answersFor ?? [] ).map( d => ( { what: d.what, names: ( d.about ?? [] ).map( call ) } ) ),
      answersTo:  ( p.answersTo ?? [] ).map( call ),
    } ) ),
    found: found.slice( 0, FOUND_SHOWN ).map( m => ( { id: m.foundAs!, statement: m.what, confidence: m.sure } ) ),
  }
}
