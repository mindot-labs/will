// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/executive.engine/beliefs.view.ts
// ─────────────────────────────────────────────────────────────
//
// Where each belief is shown (ONTOLOGY §4.3).
//
// What the mind knows about someone stands on their line, and what it knows of a kind on
// the kind's, while something in view is of it; everything else under `## My Beliefs`,
// naming its subject. Whatever is not shown is counted and can be asked for. The
// executive and every facet get this from one context, so a fact is in the same place
// whichever of them is thinking.

import type { ExecutiveContext } from '#faculties/executive.engine/types'
import { identityOf, kindHeldIn, wordingOf, type Belief } from '#faculties/semantic.engine/types'
import { beingWord, isConceptId, resolveSubjects, SELF_ID, type Resolver } from '#cognition/social.identity'

type Shown  = ExecutiveContext['beliefs'][number]
type Known  = NonNullable<ExecutiveContext['knownEntities']>[number]
type Kind   = NonNullable<ExecutiveContext['kinds']>[number]
/** Whoever or whatever a belief can be about, as far as naming them goes. */
type Named  = Pick<Known, 'name' | 'minds' | 'handles' | 'ids'>

/** Most beliefs `## My Beliefs` shows, and most of any one category among them. */
const BELIEFS_SHOWN    = 30
const PER_CATEGORY_CAP = 8

/** Facts shown on a referent's line or a kind's, and on the line of someone this call is with. */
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
  /** The same referents, with what is known about each. */
  known:   Known[]
  /** The kinds something in view is of, with what is known of each, and then the rest. */
  kinds:   { inView: Kind[]; beyond: Kind[] }
}

/**
 * `known` in the order the view ranks them, the first `inView` of them shown;
 * `withMe` are those this call is with.
 */
export function viewBeliefs( o: {
  held:    readonly Belief[]
  known:   readonly Known[]
  kinds:   readonly Kind[]
  inView:  number
  withMe:  ReadonlySet<string>
  tick:    number
  goals:   ReadonlyArray<{ tags: string[]; requestingEntityId?: string }>
  resolve: Resolver
} ): BeliefsView {
  const known     = new Map<string, Named>( [ ...o.kinds, ...o.known ].map( k => [ k.keid, k ] ) )
  // Names that more than one thing known bears: *Cement delivery* alone says none of them.
  const borne     = new Map<string, number>()
  for( const { name } of known.values() ) if( name ) borne.set( nameKey( name ), ( borne.get( nameKey( name ) ) ?? 0 ) + 1 )
  const shared    = new Set( [ ...borne ].flatMap( ( [ n, count ] ) => count > 1 ? [ n ] : [] ) )
  const goalTags  = new Set( o.goals.flatMap( g => g.tags ) )
  const goalAbout = new Set( resolveSubjects( o.goals.flatMap( g => [
    ...g.tags.filter( t => t.startsWith('keid:') ).map( t => t.slice( 'keid:'.length ) ),
    ...( g.requestingEntityId ? [ g.requestingEntityId ] : [] ),
  ] ), o.resolve ) )

  // That something is of a kind is said on its line (`is`), so it is in no list here.
  const onItsLine = ( b: Belief ): boolean => {
    const k = kindHeldIn( b )
    return !!k && known.has( k.keid ) && known.has( k.concept )
  }

  const ranked = o.held
    .filter( b => !onItsLine( b ) )
    .map( b => {
      const recency = Math.max( RECENCY_FLOOR, 1 / ( 1 + Math.max( 0, o.tick - b.lastUpdatedAt ) / RECENCY_HALF_LIFE ) )
      const wanted  = b.tags.some( t => goalTags.has( t ) ) || b.about?.some( id => goalAbout.has( id ) )
      const subject = subjectLabel( b, known, shared )
      const onLine  = Object.fromEntries( ( b.about ?? [] ).flatMap( id => {
        const lead = subjectLabel( b, known, shared, id )
        return lead ? [ [ id, lead ] ] : []
      } ) )
      return {
        score: b.confidence * recency * ( wanted ? GOAL_BOOST : 1 ),
        view:  { statement: b.statement, category: b.category, confidence: b.confidence,
                 ...( b.about ? { about: b.about } : {} ), ...( b.relation ? { relation: b.relation } : {} ),
                 ...( subject ? { subject } : {} ), ...( Object.keys( onLine ).length > 0 ? { onLine } : {} ) } as Shown,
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

  // One out of view gets theirs too: they are shown when it is asked for.
  const onLines = new Set<string>()
  const withFacts = <T extends { keid: string }>( k: T, inView: boolean ): T => {
    const held = theirs.get( k.keid )
    if( !held ) return k
    const facts: Shown[] = []
    const told  = new Set<string>()
    for( const b of held ){
      if( facts.length === ( o.withMe.has( k.keid ) ? FACTS_SHOWN_WITH : FACTS_SHOWN ) ) break
      const says = saysOf( b, known )
      if( told.has( says ) ) continue
      told.add( says )
      facts.push( b )
    }
    if( inView ){
      onLines.add( k.keid )
      for( const f of facts ) shown.add( f )
    }
    return { ...k, facts, factsHeld: held.length }
  }
  const referents = o.known.map( ( k, i ) => withFacts( k, i < o.inView ) )
  const here      = new Set( o.known.slice( 0, o.inView ).flatMap( k => [ ...( k.is ?? [] ), ...( k.told ?? [] ) ].map( x => x.concept ) ) )
  const kinds     = {
    inView: o.kinds.filter( k =>  here.has( k.keid ) ).map( k => withFacts( k, true ) ),
    beyond: o.kinds.filter( k => !here.has( k.keid ) ).map( k => withFacts( k, false ) ),
  }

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
  return { beliefs, known: referents, kinds, beyond: [ ...rest.filter( b => !repeats.has( b ) ), ...rest.filter( b => repeats.has( b ) ) ] }
}

/**
 * Who a belief is about, as its line names them — nothing for the world at large,
 * or when the sentence names them itself. One without a name yet is "someone" or
 * "something", with where they are reached, so two of them are told apart.
 *
 * A thing its host vouches for has an id to be told apart by: in place of a name, and
 * beside one that something else bears too, whatever the sentence says.
 *
 * Where one stands to another, how is said with the second: *Ines runs the greenhouse*.
 * On the line of one it is about, `of`, that one needs no naming: the greenhouse's says
 * *Ines: runs it*, and hers *runs the greenhouse: runs it*.
 */
function subjectLabel( b: Belief, known: ReadonlyMap<string, Named>, shared: ReadonlySet<string>, of?: string ): string | undefined {
  const about = b.about ?? []
  const label = ( id: string ): string | undefined => {
    if( id === of ) return undefined
    if( id === SELF_ID ) return names( b.statement, [ 'I', 'me', 'my', 'mine' ] ) ? undefined : 'I'
    const p = known.get( id )
    if( !p && isConceptId( id ) ) return undefined   // a kind on its way; the words say which
    const hostId = p?.ids?.[ 0 ]
    if( hostId && ( !p!.name || shared.has( nameKey( p!.name ) ) ) )
      return p!.name ? `${ p!.name } (${ hostId })` : hostId
    const name = p?.name ?? ( p || /^\S*:\S+$/.test( id ) ? undefined : id )
    if( name ) return names( b.statement, calledBy( p ?? { name } ) ) ? undefined : name
    const at = p ? p.handles?.[ 0 ]?.keid : id.startsWith('ke:') ? undefined : id
    return `${ beingWord( p?.minds ) }${ at ? ` (${ at })` : '' }`
  }

  if( b.relation ){
    const [ who, ...whom ] = [ label( about[ 0 ]! ), ...about.slice( 1 ).map( label ) ]
    const to = whom.filter( Boolean ).join(' and ')
    return [ who, ...( to ? [ b.relation, to ] : [] ) ].filter( Boolean ).join(' ') || undefined
  }
  // Nothing says how they stand. On a line that is not the first's, who it is about.
  const unnamed = ( of === undefined ? about : about.slice( 0, 1 ) ).map( label ).filter( Boolean )
  return unnamed.length > 0 ? unnamed.join(' and ') : undefined
}

const nameKey = ( name: string ): string => name.trim().toLowerCase()

// ── What a sentence says ──────────────────────────────────────

const words = ( s: string ): string[] =>
  ( s.normalize('NFKC').toLowerCase().match( /[\p{L}\p{N}]+(?:['’.:-][\p{L}\p{N}]+)*/gu ) ?? [] ).map( w => w.replaceAll( '’', "'" ) )

/**
 * What one goes by in a sentence: all of their name, and for someone the first word of it
 * where it is written as a name. Of *the main valve* that word is *the*, and every sentence
 * with a *the* in it was taken to have named the valve already.
 */
function calledBy( p: Pick<Named, 'name' | 'minds'> | undefined ): string[] {
  const [ first, ...rest ] = p?.name?.trim().split( /\s+/ ) ?? []
  if( !first ) return []
  return [ [ first, ...rest ].join(' '), ...( rest.length > 0 && p!.minds && /^\p{Lu}/u.test( first ) ? [ first ] : [] ) ]
}

/** Whether a sentence names someone or something, by any of what they go by. */
function names( statement: string, called: string[] ): boolean {
  const said = ` ${ words( statement ).map( w => w.replace( /'s$/, '') ).join(' ') } `
  return called.some( c => { const full = words( c ).join(' '); return full.length > 0 && said.includes(` ${ full } `) } )
}

/**
 * What a belief says where it is shown. Two that say the same are shown once.
 *
 * The line has already named its one subject, so "Mara is allergic to nuts" and "is
 * allergic to nuts" say the same there. Only a name that BEGINS the sentence goes:
 * anywhere else it is part of what is said ("thanked Mara"). With two subjects, which
 * comes first is what it says.
 */
function saysOf( b: Shown, known: ReadonlyMap<string, Named> ): string {
  const said = wordingOf( b.statement )
  const lead = b.about?.length === 1
    ? calledBy( known.get( b.about[ 0 ]! ) ).map( wordingOf ).find( n => n && said.startsWith(`${ n } `) )
    : undefined
  return identityOf( b as Belief, lead ? said.slice( lead.length + 1 ) : said )
}
