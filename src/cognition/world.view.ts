// ─────────────────────────────────────────────────────────────
// src/cognition/world.view.ts — what the mind makes of its world, for its host to read
// ─────────────────────────────────────────────────────────────
//
// The way back to the host (ONTOLOGY §5). What it said of its world and what the mind
// found are handed over beside each other: the kinds, the things, how they stand to each
// other, how sure the mind is, and where the two cannot both be so.
//
// Computed from state when asked, and a copy of it: nothing here writes, and nothing done
// to what it returns reaches the mind. A host that thinks the mind is wrong can tell it
// so, as anyone may. It cannot correct it.
//
// `differs` holds only what can be compared exactly. A sentence is never judged against a
// sentence: no measure of text tells a paraphrase from a contradiction (§8.6), so what
// was said and what was found stand side by side, for whoever reads them to see.
// ─────────────────────────────────────────────────────────────

import type { ReadonlySimulationState } from '#core/types'
import { whatIsMine } from '#cognition/my.place'
import { canonicalOf, CONCEPT_TYPE, DOSSIER_TYPE, isConceptId, isReferentId, readAliases, readHandles, readVouched, toldKinds, type Vouched } from '#cognition/social.identity'
import { readDeclared, type DeclaredKind, type DeclaredWorld } from '#cognition/world.description'
import { kindHeldIn } from '#faculties/semantic.engine/types'

/** Someone, something or a kind. `agent-self` is the mind. */
export interface Named {
  id:     string
  /** What the mind calls it. */
  name?:  string
  /** What its host calls it: the ids it was given by, and the addresses it is met at. */
  given?: string[]
}

/** Something the mind holds to be so, as it says it, and how sure it is (0 to 1). */
export interface Found {
  belief:     string
  statement:  string
  confidence: number
}

export interface KindView extends Named {
  told?:  Omit<DeclaredKind, 'id' | 'name'>
  /** Whether those of this kind are someone, as the mind found. Absent: it has not said. */
  minds?: boolean
  found:  Found[]
}

export interface ThingView extends Named {
  /** The kinds its host said it is of. */
  told:   Named[]
  /** The kinds the mind found it is of, the surest first. */
  is:     Array<Named & { confidence: number }>
  /** Whether it is someone, by the best the mind has to go on. */
  minds?: boolean
  found:  Found[]
}

/** How two or more of them stand to each other: the first, to the others. */
export interface RelationView extends Found {
  relation: string
  about:    Named[]
}

/** What cannot both be so: of which kind it is, or whether it is someone (true) or something (false). */
export type Difference = { of: Named } & (
  | { on: 'kind';  told: Named[]; found: Array<Named & { confidence: number }> }
  | { on: 'minds'; told: boolean; found: boolean }
)

export interface WorldView {
  /** The description as it stands, everything merged. */
  told:       DeclaredWorld
  kinds:      KindView[]
  things:     ThingView[]
  relations:  RelationView[]
  /** What the mind found is its to look after here, that nobody told it. */
  answersFor: Found[]
  differs:    Difference[]
}

/** A host reads this of a mind that may have been written by an older build: what is not a list is an empty one. */
const listed = <T>( v: unknown ): T[] => Array.isArray( v ) ? v as T[] : []

/** What the mind was told of its world, what it found, and where they differ. */
export function viewWorld( { entities }: Pick<ReadonlySimulationState, 'entities'> ): WorldView {
  const told    = readDeclared( entities )
  const aliases = readAliases( entities as never )
  const all     = [ ...entities.values() ]
  const of      = ( type: string ) => all.filter( e => e.type === type ).map( e => ( { id: e.id, ...e.metadata } ) as Record<string, unknown> & { id: string } )

  // ── By name ───────────────────────────────────────────────────
  const concepts = new Map( of( CONCEPT_TYPE ).map( c => [ c.id, c as { name?: string; minds?: boolean } ] ) )
  const declared = toldKinds( entities, aliases )
  const dossiers = new Map( of( DOSSIER_TYPE ).filter( d => typeof d['keid'] === 'string').map( d => [ d['keid'] as string, d ] ) )

  // Every id the world knows each by (`addressesOf`, for all of them at once).
  const addresses = new Map<string, string[]>()
  for( const address of aliases.keys() ){
    if( isReferentId( address ) || isConceptId( address ) ) continue
    const id = canonicalOf( aliases, address )
    addresses.set( id, [ ...( addresses.get( id ) ?? [] ), address ] )
  }

  const named = ( ref: string ): Named => {
    const id   = canonicalOf( aliases, ref )
    const d    = dossiers.get( id )
    const name = ( isConceptId( id ) ? concepts.get( id )?.name ?? declared.get( id )?.name : d?.['name'] ) as string | undefined
    const given = d ? [ ...new Set( [ ...readVouched( d ).map( v => v.id ), ...readHandles( d ).map( h => h.keid ), ...( addresses.get( id ) ?? [] ) ] ) ] : []
    return { id, ...( name ? { name } : {} ), ...( given.length > 0 ? { given } : {} ) }
  }

  // ── What was found ────────────────────────────────────────────
  // Without `lastUpdatedAt` it is a copy on its way to being held (semantic.engine/integrator).
  const beliefs = of('belief').filter( b => b['lastUpdatedAt'] !== undefined )
    .map( b => ( { belief: b.id, statement: b['statement'] as string, confidence: b['confidence'] as number,
                   about: listed<string>( b['about'] ), relation: b['relation'] as string | undefined } ) )
    .sort( ( a, b ) => b.confidence - a.confidence || ( a.belief < b.belief ? -1 : 1 ) )

  const found     = new Map<string, Found[]>()
  const relations: RelationView[] = []
  for( const { about, relation, ...b } of beliefs ){
    if( kindHeldIn( { about, relation } ) ) continue      // on the thing, as `is`
    if( relation && about.length > 1 ) relations.push( { ...b, relation, about: about.map( named ) } )
    else for( const id of new Set( about.map( a => canonicalOf( aliases, a ) ) ) ) found.set( id, [ ...( found.get( id ) ?? [] ), b ] )
  }

  // ── Beside what was told ──────────────────────────────────────
  const differs: Difference[] = []

  const kinds = [ ...new Set( [ ...declared.keys(), ...concepts.keys() ] ) ].map( ( id ): KindView => {
    const { id: _id, name: _name, ...said } = declared.get( id ) ?? { id, name: '' }
    const minds = concepts.get( id )?.minds
    if( said.minds !== undefined && minds !== undefined && said.minds !== minds )
      differs.push( { of: named( id ), on: 'minds', told: said.minds, found: minds } )
    return { ...named( id ), ...( declared.has( id ) ? { told: said } : {} ), ...( minds === undefined ? {} : { minds } ), found: found.get( id ) ?? [] }
  } )

  const things = [ ...dossiers ].map( ( [ keid, d ] ): ThingView => {
    const toldIs = [ ...new Set( readVouched( d ).flatMap( ( v: Vouched ) => v.is ? [ canonicalOf( aliases, v.is ) ] : [] ) ) ]
    const is     = listed<{ concept: string; confidence: number }>( d['is'] )
      .map( k => ( { ...named( k.concept ), confidence: k.confidence } ) )
    if( toldIs.length > 0 && is.length > 0 && !is.some( k => toldIs.includes( k.id ) ) )
      differs.push( { of: named( keid ), on: 'kind', told: toldIs.map( named ), found: is } )

    // Only where the thing itself showed it. What its kind settled is the kind's difference.
    const minds     = d['minds'] as boolean | undefined
    const toldMinds = toldIs.map( id => declared.get( id )?.minds ).find( m => m !== undefined )
    if( ( d['mindsBy'] === 'voice' || d['mindsBy'] === 'verdict' ) && toldMinds !== undefined && minds !== toldMinds )
      differs.push( { of: named( keid ), on: 'minds', told: toldMinds, found: minds! } )
    return { ...named( keid ), told: toldIs.map( named ), is, ...( minds === undefined ? {} : { minds } ), found: found.get( keid ) ?? [] }
  } )

  return structuredClone( {
    told, kinds, things, relations, differs,
    answersFor: whatIsMine( entities ).flatMap( m => m.foundAs ? [ { belief: m.foundAs, statement: m.what, confidence: m.sure } ] : [] ),
  } )
}
