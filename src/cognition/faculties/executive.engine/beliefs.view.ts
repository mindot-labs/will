// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/executive.engine/beliefs.view.ts
// ─────────────────────────────────────────────────────────────
//
// Where each belief is shown (ONTOLOGY §4.3).
//
// What the mind knows about someone stands on their line; everything else under
// `## My Beliefs`, naming its subject. Whatever is not shown is counted and can be
// asked for. The executive and every facet get this from one context, so a fact is
// in the same place whichever of them is thinking.

import type { ExecutiveContext } from '#faculties/executive.engine/types'
import { identityOf, wordingOf, type Belief } from '#faculties/semantic.engine/types'
import { resolveSubjects, type Resolver } from '#cognition/social.identity'

type Shown  = ExecutiveContext['beliefs'][number]
type Person = NonNullable<ExecutiveContext['knownEntities']>[number]

/** Most beliefs `## My Beliefs` shows, and most of any one category among them. */
const BELIEFS_SHOWN    = 30
const PER_CATEGORY_CAP = 8

/** Facts shown on a person's line, and on the line of someone this call is with. */
export const FACTS_SHOWN      = 4
export const FACTS_SHOWN_WITH = 12

/** Ticks after which a belief's recency halves, and the least it falls to. */
const RECENCY_HALF_LIFE = 200
const RECENCY_FLOOR     = 0.4
/** What an active goal adds to a belief about its subject, or sharing its tag. */
const GOAL_BOOST        = 1.4

export interface BeliefsView {
  /** What `## My Beliefs` shows, best first. */
  beliefs: Shown[]
  /** What is in view nowhere, in the order it would have come, repeats last. */
  beyond:  Shown[]
  /** The same people, with what is known about each. */
  people:  Person[]
}

/**
 * `people` in the order the view ranks them, the first `inView` of them shown;
 * `withMe` are those this call is with.
 */
export function viewBeliefs( o: {
  held:    readonly Belief[]
  people:  readonly Person[]
  inView:  number
  withMe:  ReadonlySet<string>
  tick:    number
  goals:   ReadonlyArray<{ tags: string[]; requestingEntityId?: string }>
  resolve: Resolver
} ): BeliefsView {
  const known     = new Map( o.people.map( p => [ p.keid, p ] ) )
  const goalTags  = new Set( o.goals.flatMap( g => g.tags ) )
  const goalAbout = new Set( resolveSubjects( o.goals.flatMap( g => [
    ...g.tags.filter( t => t.startsWith('keid:') ).map( t => t.slice( 'keid:'.length ) ),
    ...( g.requestingEntityId ? [ g.requestingEntityId ] : [] ),
  ] ), o.resolve ) )

  const ranked = o.held
    .map( b => {
      const recency = Math.max( RECENCY_FLOOR, 1 / ( 1 + Math.max( 0, o.tick - b.lastUpdatedAt ) / RECENCY_HALF_LIFE ) )
      const wanted  = b.tags.some( t => goalTags.has( t ) ) || b.about?.some( id => goalAbout.has( id ) )
      const subject = subjectLabel( b, known )
      return {
        score: b.confidence * recency * ( wanted ? GOAL_BOOST : 1 ),
        view:  { statement: b.statement, category: b.category, confidence: b.confidence,
                 ...( b.about ? { about: b.about } : {} ), ...( subject ? { subject } : {} ) } as Shown,
      }
    } )
    .sort( ( a, b ) => b.score - a.score )
    .map( r => r.view )

  const shown  = new Set<Shown>()
  const theirs = new Map<string, Shown[]>()
  for( const b of ranked )
    for( const id of b.about ?? [] ){
      const of = theirs.get( id )
      if( of ) of.push( b )
      else theirs.set( id, [ b ] )
    }

  // Someone out of view gets theirs too: they are shown when the person is asked for.
  const onLines = new Set<string>()
  const people  = o.people.map( ( p, i ) => {
    const held = theirs.get( p.keid )
    if( !held ) return p
    const facts: Shown[] = []
    const told  = new Set<string>()
    for( const b of held ){
      if( facts.length === ( o.withMe.has( p.keid ) ? FACTS_SHOWN_WITH : FACTS_SHOWN ) ) break
      const says = saysOf( b, known )
      if( told.has( says ) ) continue
      told.add( says )
      facts.push( b )
    }
    if( i < o.inView ){
      onLines.add( p.keid )
      for( const f of facts ) shown.add( f )
    }
    return { ...p, facts, factsHeld: held.length }
  } )

  const beliefs: Shown[] = []
  const told    = new Set<string>()
  const repeats = new Set<Shown>()
  const counts  = new Map<string, number>()
  for( const b of ranked ){
    if( beliefs.length === BELIEFS_SHOWN ) break
    if( b.about?.some( id => onLines.has( id ) ) ) continue
    const count = counts.get( b.category ) ?? 0
    if( count === PER_CATEGORY_CAP ) continue
    const says = saysOf( b, known )
    if( told.has( says ) ){ repeats.add( b ); continue }
    told.add( says )
    counts.set( b.category, count + 1 )
    beliefs.push( b )
    shown.add( b )
  }

  const rest = ranked.filter( b => !shown.has( b ) )
  return { beliefs, people, beyond: [ ...rest.filter( b => !repeats.has( b ) ), ...rest.filter( b => repeats.has( b ) ) ] }
}

/**
 * Who a belief is about, as its line names them — nothing for the world at large,
 * or when the sentence names them itself. Someone without a name yet is "someone",
 * with where they are reached, so two of them are told apart.
 */
function subjectLabel( b: Belief, known: ReadonlyMap<string, Person> ): string | undefined {
  const unnamed = ( b.about ?? [] ).flatMap( id => {
    const p    = known.get( id )
    const name = p?.name ?? ( p || /^\S*:\S+$/.test( id ) ? undefined : id )
    if( name ) return names( b.statement, name ) ? [] : [ name ]
    const at = p ? p.handles?.[ 0 ]?.keid : id.startsWith('ke:') ? undefined : id
    return [ `${ p?.kind === 'thing' ? 'something' : 'someone' }${ at ? ` (${ at })` : '' }` ]
  } )
  return unnamed.length > 0 ? unnamed.join(' and ') : undefined
}

// ── What a sentence says ──────────────────────────────────────

const words = ( s: string ): string[] =>
  ( s.normalize('NFKC').toLowerCase().match( /[\p{L}\p{N}]+(?:['’.:-][\p{L}\p{N}]+)*/gu ) ?? [] ).map( w => w.replaceAll( '’', "'" ) )

/** Whether a sentence names someone, by all of their name or the first word of it. */
function names( statement: string, name: string ): boolean {
  const said = ` ${ words( statement ).map( w => w.replace( /'s$/, '') ).join(' ') } `
  const full = words( name )
  return full.length > 0 && ( said.includes(` ${ full.join(' ') } `) || said.includes(` ${ full[ 0 ] } `) )
}

/**
 * What a belief says where it is shown. Two that say the same are shown once.
 *
 * The line has already named its one subject, so "Mara is allergic to nuts" and "is
 * allergic to nuts" say the same there. Only a name that BEGINS the sentence goes:
 * anywhere else it is part of what is said ("thanked Mara"). With two subjects, which
 * comes first is what it says.
 */
function saysOf( b: Shown, known: ReadonlyMap<string, Person> ): string {
  const said = wordingOf( b.statement )
  const name = wordingOf( ( b.about?.length === 1 && known.get( b.about[ 0 ]! )?.name ) || '')
  const lead = [ name, name.split(' ')[ 0 ]! ].find( n => n && said.startsWith(`${ n } `) )
  return identityOf( b as Belief, lead ? said.slice( lead.length + 1 ) : said )
}
