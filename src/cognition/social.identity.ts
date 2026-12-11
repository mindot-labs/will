// ─────────────────────────────────────────────────────────────
// src/cognition/social.identity.ts  —  what something IS, vs where to find it
// ─────────────────────────────────────────────────────────────
//
// A `keid` used to be minted by the transport: `discord:${author.id}`,
// `whatsapp:${userId}`. Identity WAS the address, and whichever channel spoke
// first won the right to name the person. Everything downstream inherited that:
// twenty-two files key off a keid, so the same human met on two channels was two
// people to the reputation tracker, the theory-of-mind model, the attachment
// bond and the PMA — with no way to notice, and no way to say so.
//
// It also made "how should I reach them?" unaskable. There was exactly one id
// and it WAS a route, so the question collapsed into a roster guess about where
// the person was last seen. Live, that sent a follow-up promised in a DM into a
// public channel, because the roster's last-seen answer is not the same question
// as "where did I promise this".
//
// So identity and route are separated here:
//
//   ke:<opaque>       — a referent. Never a route. The anchor everything hangs on.
//   handle            — a way that referent has been reachable, with the
//                       circumstances under which it worked.
//
// Deliberately NOT social-only. `keid` has always stood for *known entity* id and
// the dossier has held things beside people since it shipped; the first cut of this
// minted `person:` ids, which was a narrower word than the system already used. A
// document, a repo, a dashboard, a place each have a what and a where, and the where
// can change while the what stays put.
//
// Two more questions about a referent are answered here, once, because each was
// answered in several places: whether it is someone or something (`mindsOf`), and what
// kind of thing it is (a concept, named by the mind's own word for it: ONTOLOGY §4.2).
//
// This is closer to how a person actually holds it. You know someone; you know
// places; and separately you know where you usually find whom. Three things that
// compose, not one contact record — which is why a handle carries evidence
// (`lastSeenTick`) rather than a priority number somebody configured.
//
// Everything here is pure and deterministic. `mintReferentId` hashes the first
// transport id ever seen for that referent, so a recorded run and its replay mint
// the same id (R2) — no clock, no counter, no RNG.
// ─────────────────────────────────────────────────────────────

import type { Tick } from '#core/types'
import { fnv1a } from '#agency/consequence'
import { readDeclared, type DeclaredKind } from '#cognition/world.description'

/**
 * Marks an id as a referent rather than an address.
 *
 * `ke` for known-entity, which is what `keid` has always stood for — the
 * vocabulary was never social. The first cut of this minted `person:` ids and
 * that was a narrower word than the system uses: the dossier has held things beside
 * people since it shipped, and the split here is not a social idea. It is referent
 * vs. access path, which is how anything is held — you remember the book, and
 * separately that it is on the shelf, on the Kindle, or at the library. A document, a
 * repo, a dashboard, a place all have several routes that come and go while the thing
 * itself stays put.
 */
export const REFERENT_PREFIX = 'ke:'

/** The mind itself, where something is said of how it stands to another. It is in nobody's record, its own included. */
export const SELF_ID = 'agent-self'

export const ALIAS_TYPE  = 'known-entity-alias'
export const DOSSIER_TYPE = 'known-entity'

/**
 * Marks an id as a KIND of thing, by a word, and never a thing. An idea has no
 * dossier, because an act is offered on everything that has one and nobody waters the
 * idea of a seedling.
 */
export const CONCEPT_PREFIX = 'co:'
export const CONCEPT_TYPE   = 'concept'

/** A KIND of thing the mind knows, by its own word for it (ONTOLOGY §4.2). Its id is its entity's id. */
export interface Concept {
  id:     string
  name:   string
  /** Whether those of this kind are someone (true) or something (false), as the mind said. Absent: it has not. */
  minds?: boolean
}

/**
 * What settled whether a referent is someone or something, the weakest first. The weaker
 * never unsettles the stronger (ONTOLOGY §4.2).
 */
export const MINDS_EVIDENCE = [ 'sense', 'kind', 'voice', 'verdict' ] as const
export type MindsBy = typeof MINDS_EVIDENCE[number]

/**
 * An id a host gave for something a signal was about, and the kind it said that is, by the
 * concept's id (ONTOLOGY §4.4). It is the host's word and stays apart from what the mind
 * finds: neither is ever written over the other (§4.5).
 */
export interface Vouched {
  id:  string
  is?: string
}

/** True for an anchor, false for a transport address (`discord:…`, `whatsapp:…`). */
export function isReferentId( id: string ): boolean {
  return id.startsWith( REFERENT_PREFIX )
}

/** True for a kind of thing. */
export function isConceptId( id: string ): boolean {
  return id.startsWith( CONCEPT_PREFIX )
}

/** What a model or a channel wrote for one line, on one line: a break inside it would start a line of the prompt's own. */
export const oneLine = ( said: string ): string => said.trim().replace( /\s+/g, ' ')

/** A kind's word, without what never makes it another one: capitals and spacing. */
export function kindWord( word: string ): string {
  return oneLine( word.normalize('NFKC') ).toLowerCase()
}

/**
 * The id of the kind a word names, or an id as it is. It IS the word, so every run mints the
 * same (R2) and no two words share one. A hash of it, as an anchor is of an address, made
 * *liquid* and *costarring* one kind; and there is nothing in a word to keep from being read.
 */
export function conceptIdOf( word: string ): string {
  return isConceptId( word.trim() ) ? word.trim() : `${ CONCEPT_PREFIX }${ kindWord( word ) }`
}

/** The word for a referent whose name is not known. */
export const beingWord = ( minds: boolean | undefined ): string =>
  minds === undefined ? 'someone or something' : minds ? 'someone' : 'something'

/**
 * Whether a dossier is someone (true), something (false), or not settled (undefined).
 *
 * A record from before this was asked holds `kind`, decided once from the sense the
 * referent arrived through: `thing`, or `sentient` for everyone else, whoever the mind
 * had only heard about included. Those were never placed by anything, so they are read
 * as not settled.
 */
export function mindsOf( dossier: Record<string, unknown> | undefined ): boolean | undefined {
  if( typeof dossier?.['minds'] === 'boolean') return dossier['minds']
  if( dossier?.['kind'] === 'thing') return false
  return dossier?.['kind'] === 'sentient' && ( num( dossier['encounterCount'] ) ?? 0 ) > 0 ? true : undefined
}

/**
 * Mint the anchor for a referent first met at `seedKeid`.
 *
 * What it is, is deliberately NOT in the id. That lives on the dossier, because it is
 * LEARNED and correctable — a handle you took for a bot turns out to be a person.
 * Baked into the id, correcting it would mean re-identifying, and every faculty
 * keyed off that id would lose its history of them at the moment it finally
 * understood what they were.
 *
 * Deterministic by construction: the same first-seen transport id always yields
 * the same referent id, so a replay of a recorded run mints identically and the
 * state hashes match (R2). A counter would drift the moment two runs met people
 * in a different order; a clock or RNG would never match at all.
 *
 * Opaque on purpose. The moment an id is readable as `ke:discord:123`
 * something downstream starts parsing it back into a route, and the separation
 * this whole module exists for quietly stops holding.
 */
export function mintReferentId( seedKeid: string ): string {
  return `${ REFERENT_PREFIX }${ fnv1a( seedKeid ).toString( 36 ) }`
}

/**
 * A way this referent has been reachable, and what happened there.
 *
 * `private` is the one fact that decides whether this is the right place for a given
 * utterance, and it was being computed at the Discord edge (`isDM`) and discarded
 * before the mind could see it.
 *
 * `lastSeenTick` is evidence, not configuration: they spoke here, so this reaches them.
 * It stood beside two ticks, last used and last answered, that nothing ever wrote, and
 * so the mind read "never answered me there" of whoever was talking to it.
 */
export interface Handle {
  /** The transport address — what a channel bridge can actually deliver to. */
  keid:             string
  /** True: only they hear what is said here. False: others can. Absent: nobody said. */
  private?:         boolean
  /** The place this is, by the anchor of its own dossier. A private one has none: it is them. */
  place?:           string
  /** When they last spoke to the mind here. Absent in a mind woken from its artifact, whose clock starts again. */
  lastSeenTick?:    Tick
  /** Free-form, so a host can mark what its own vocabulary cares about. */
  tags?:            string[]
}

interface EntityLike {
  type:      string
  /** A frozen state entity may hand metadata over as either shape. */
  metadata?: ReadonlyMap<string, unknown> | Record<string, unknown>
}

/** Normalize whichever shape metadata arrived in. */
function meta( e: EntityLike ): Record<string, unknown> {
  const m = e.metadata
  if( !m ) return {}
  return m instanceof Map ? Object.fromEntries( m ) : m as Record<string, unknown>
}

function str( v: unknown ): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined
}

function num( v: unknown ): number | undefined {
  return typeof v === 'number' && Number.isFinite( v ) ? v : undefined
}

/**
 * The handles a dossier holds, read whole. One saved before 2026-12-11 says `kind:
 * 'dm' | 'room' | 'unknown'`, a chat application's words for the same one bit.
 */
export function readHandles( dossier: Record<string, unknown> | undefined ): Handle[] {
  const held = dossier?.['handles']
  if( !Array.isArray( held ) ) return []
  return ( held as Array<Handle & { kind?: string }> )
    .filter( h => typeof h?.keid === 'string')
    .map( ( { kind, ...h } ) => h.private !== undefined || ( kind !== 'dm' && kind !== 'room' ) ? h : { ...h, private: kind === 'dm' } )
}

/**
 * alias keid → canonical referent id.
 *
 * Every transport address a referent has been met at is an alias of its anchor,
 * which is what lets the twenty-two keid consumers keep working untouched: they
 * still see one opaque string per referent, it is simply no longer a route.
 */
export function readAliases( entities: ReadonlyMap<string, EntityLike> ): Map<string, string> {
  const out = new Map<string, string>()
  for( const [ , e ] of entities ){
    if( e.type !== ALIAS_TYPE ) continue
    const m = meta( e )
    const a = str( m['aliasKeid'] )
    const c = str( m['canonicalKeid'] )
    if( a && c ) out.set( a, c )
  }
  return out
}

/** The ids a dossier's host vouches for, read whole. Empty for one nobody has named in a signal. */
export function readVouched( dossier: Record<string, unknown> | undefined ): Vouched[] {
  const held = dossier?.['vouched']
  return Array.isArray( held ) ? ( held as Vouched[] ).filter( v => typeof v?.id === 'string') : []
}

/**
 * The kinds a dossier is of, believed or told, each once and as the concept it means now.
 * What the mind finds comes first.
 */
export function kindsOf(
  dossier: { is?: readonly { concept: string }[]; vouched?: readonly Vouched[] },
  aliases: ReadonlyMap<string, string>,
): string[] {
  return [ ...new Set( [ ...( dossier.is ?? [] ).map( k => k.concept ), ...( dossier.vouched ?? [] ).flatMap( v => v.is ? [ v.is ] : [] ) ]
    .map( id => canonicalOf( aliases, id ) ) ) ]
}

/** Follow an alias chain to the anchor. Cycle-safe; returns the input when unaliased. */
export function canonicalOf( aliases: ReadonlyMap<string, string>, keid: string ): string {
  const seen = new Set<string>()
  let id = keid
  while( true ){
    const next = aliases.get( id )
    if( !next || next === id || seen.has( next ) ) return id
    seen.add( id )
    id = next
  }
}

/**
 * What its host says of each kind, under the kind the mind holds it as. Where the mind came
 * to hold two of them as one, everything said of either is still said of it: what it finds
 * never takes away what it was told (ONTOLOGY §4.5).
 */
export function toldKinds( entities: ReadonlyMap<string, { type: string; metadata?: unknown }>, aliases?: ReadonlyMap<string, string> ): Map<string, DeclaredKind> {
  const out = new Map<string, DeclaredKind>()
  const { kinds } = readDeclared( entities )
  if( kinds.length === 0 ) return out

  aliases ??= readAliases( entities as never )
  for( const kind of kinds ){
    const id  = canonicalOf( aliases, kind.id ), was = out.get( id )
    if( !was ){ out.set( id, { ...kind, id } ); continue }
    const description = [ was.description, kind.description ].filter( Boolean ).join('; ')
    const relations   = [ ...( was.relations ?? [] ), ...( kind.relations ?? [] ) ]
    out.set( id, { ...kind, ...was, ...( description ? { description } : {} ), ...( relations.length > 0 ? { relations } : {} ) } )
  }
  return out
}

/** A reference, resolved to the anchor it means — or undefined when it means nobody known. */
export type Resolver = ( ref: string ) => string | undefined

/**
 * Resolve anything the mind might name — an anchor, a transport address, a
 * learned name, or a private thread — to the anchor.
 *
 * ONE resolver, because there were two and they disagreed:
 * `extractKnownEntities` folded aliases (so the prompt showed one person) while
 * `resolveKnownEntity` did not (so willing a reach-out to that same person could
 * resolve to a keid that had been merged away, and the intention evaporated).
 * Same question, two answers, in the same tick. Facts then had none at all: they
 * were filed under whatever the model typed, and one person's six facts stood
 * under their address and their first name, never under them.
 *
 * Name matching comes after ids and is exact. It is the weakest evidence here —
 * two people genuinely can share a name — and the KnownEntityTracker's
 * recognition pass already guards fusing them. Things a host vouches for share names as a
 * matter of course, so one that only they bear, and two of them do, means neither: an act
 * toward *Cement delivery* went to whichever came first. Whoever bears it without being
 * vouched for is meant before any of them.
 *
 * A private thread is the one id `## Who and What I Know` shows for a person, so the
 * mind names people by it. It means them as long as they alone are reached there;
 * where others can hear is a place with a dossier of its own, and never means who is
 * in it.
 *
 * A whole label read off the prompt, *Cement delivery (erp:D-9)*, means the id in it: that
 * is the part that says which one.
 *
 * Last, the anchor this address WOULD mint, when it is held: an artifact from before
 * they carried addresses has the dossiers alone, and minting is deterministic.
 *
 * Built once and asked many times; the tables are read on the first question.
 */
export function referentResolver(
  aliases: ReadonlyMap<string, string>,
  known:   Iterable<{ keid: string; name?: string; handles?: readonly Handle[]; vouched?: readonly Vouched[] }>,
): Resolver {
  const held    = new Set<string>()
  const byWord  = new Map<string, string>()
  const byName  = new Map<string, { keid?: string; vouched: boolean }>()   // no keid: more than one, all vouched
  const threads = new Map<string, string | null>()   // null: more than one someone there
  const spelled = new Map<string, string>()
  let   read    = false

  const first = ( key: string, keid: string ): void => { if( key && !byWord.has( key ) ) byWord.set( key, keid ) }
  const readTables = (): void => {
    read = true
    for( const k of known ){
      held.add( k.keid )
      first( k.keid.toLowerCase(), k.keid )
      const name = k.name?.trim().toLowerCase()
      if( name ){
        const vouched = !!k.vouched?.length
        const bearer  = byName.get( name )
        if( !bearer || ( bearer.vouched && !vouched ) ) byName.set( name, { keid: k.keid, vouched } )
        else if( bearer.vouched ) byName.set( name, { vouched } )
      }
      for( const h of k.handles ?? [] ){
        if( h.private === false ) continue
        const at = h.keid.toLowerCase()
        threads.set( at, threads.has( at ) && threads.get( at ) !== k.keid ? null : k.keid )
      }
    }
    for( const alias of aliases.keys() )
      if( !isConceptId( alias ) && !spelled.has( alias.toLowerCase() ) ) spelled.set( alias.toLowerCase(), alias )
  }

  const resolve: Resolver = ref => {
    const raw = ref.trim()
    if( !raw ) return undefined
    if( !read ) readTables()

    const direct = canonicalOf( aliases, raw )
    if( held.has( direct ) ) return direct

    const needle = raw.toLowerCase()
    const found  = byWord.get( needle ) ?? byName.get( needle )?.keid ?? threads.get( needle )
    if( found ) return canonicalOf( aliases, found )

    // A known alias whose dossier was absorbed — still a real reference to someone.
    const alias = spelled.get( needle )
    if( alias ) return canonicalOf( aliases, alias )

    const minted = canonicalOf( aliases, mintReferentId( raw ) )
    if( held.has( minted ) ) return minted

    const beside = /\((\S+:[^\s,)]+)[^()]*\)$/.exec( raw )?.[ 1 ]
    return beside ? resolve( beside ) : undefined
  }
  return resolve
}

/** The resolver over what is in state. State is not read until something is asked. */
export function resolverOf( entities: ReadonlyMap<string, EntityLike> ): Resolver {
  let over: Resolver | undefined
  return ref => ( over ??= referentResolver( readAliases( entities ), dossiersOf( entities ) ) )( ref )
}

function* dossiersOf( entities: ReadonlyMap<string, EntityLike> ): Iterable<{ keid: string; name?: string; handles?: readonly Handle[]; vouched?: readonly Vouched[] }> {
  for( const [ , e ] of entities ){
    if( e.type !== DOSSIER_TYPE ) continue
    const m    = meta( e )
    const keid = str( m['keid'] )
    if( !keid ) continue
    const name = str( m['name'] )
    yield { keid, ...( name ? { name } : {} ), handles: readHandles( m ), vouched: readVouched( m ) }
  }
}

/**
 * What a belief can be about: anyone or anything the mind knows, else a kind it holds or
 * was told of, named by its word or by its id.
 *
 * The referent comes first, so a word that is both somebody's name and a kind means the
 * somebody. An id is never a name: one who calls themself `co:valve` would otherwise be
 * given all that is known of valves. Kept apart from `resolverOf`, which is what an act
 * goes through: an act is toward something in the world, and a kind is not in it.
 */
export function subjectResolverOf( entities: ReadonlyMap<string, EntityLike> ): Resolver {
  const who = resolverOf( entities )
  let aliases: ReadonlyMap<string, string> | undefined
  let told:    ReadonlyMap<string, DeclaredKind> | undefined
  return ref => {
    const referent = isConceptId( ref.trim() ) ? undefined : who( ref )
    if( referent ) return referent
    const kind = canonicalOf( aliases ??= readAliases( entities ), conceptIdOf( ref ) )
    if( entities.get( kind )?.type === CONCEPT_TYPE ) return kind
    return ( told ??= toldKinds( entities, aliases ) ).has( kind ) ? kind : undefined
  }
}

/** One question of it. To ask several, hold a `resolverOf`. */
export function resolveKeid( entities: ReadonlyMap<string, EntityLike>, ref: string ): string | undefined {
  return resolverOf( entities )( ref )
}

/**
 * Who or what something is about, each as the anchor it means and each once, in
 * the order given. A reference that means nobody yet stays as it was written: it
 * is tried again later, so a name heard before its owner is met finds them.
 *
 * Takes what a model or an old record may hold — a bare string, a list with holes
 * — and gives undefined for nothing at all, which is the world at large. The mind
 * itself is left out: what it holds about itself alone is a self-belief. `self` keeps it
 * beside another, where the thing held is how the two stand (*I answer for the north beds*).
 */
export function resolveSubjects( refs: unknown, resolve: Resolver, o: { self?: boolean } = {} ): string[] | undefined {
  const named  = ( Array.isArray( refs ) ? refs : [ refs ] )
    .filter( ( r ): r is string => typeof r === 'string' && r.trim().length > 0 )
    .map( r => r.trim() )
  const about  = [ ...new Set( named.map( r => r === SELF_ID ? r : resolve( r ) ?? r ) ) ]
  const others = about.filter( id => id !== SELF_ID )
  return others.length === 0 ? undefined : o.self ? about : others
}

/**
 * What to call one where something else may go by the same name: by its name and the id
 * its host gave it, or by that id while it has no name. A hundred deliveries are called
 * *Cement delivery*, and an act toward one of them is not toward another.
 */
export function calledOf( d: { name?: string; vouched?: readonly Vouched[] } | undefined ): string | undefined {
  const name = d?.name?.trim() || undefined
  const id   = d?.vouched?.[ 0 ]?.id
  return name && id ? `${ name } (${ id })` : name ?? id
}

/** `calledOf` for everyone and everything known, by whose it is. */
export function callsOf( entities: ReadonlyMap<string, EntityLike> ): Map<string, string> {
  return new Map( [ ...dossiersOf( entities ) ].flatMap( d => { const c = calledOf( d ); return c ? [ [ d.keid, c ] as const ] : [] } ) )
}

/** Every name the mind has learned, by whose it is, and never a placeholder for one it has not. */
export function namesOf( entities: ReadonlyMap<string, EntityLike> ): Map<string, string> {
  return new Map( [ ...dossiersOf( entities ) ].flatMap( d => d.name?.trim() ? [ [ d.keid, d.name.trim() ] as const ] : [] ) )
}

/** Every route the mind holds for this referent, where they last spoke first. */
export function handlesOf( entities: ReadonlyMap<string, EntityLike>, referentId: string ): Handle[] {
  for( const [ , e ] of entities ){
    if( e.type !== DOSSIER_TYPE || str( meta( e )['keid'] ) !== referentId ) continue
    return readHandles( meta( e ) )
      .sort( ( a, b ) =>
        ( b.lastSeenTick ?? -1 ) - ( a.lastSeenTick ?? -1 )
        || ( a.keid < b.keid ? -1 : a.keid > b.keid ? 1 : 0 ) )
  }
  return []
}

/**
 * Every address the world knows this referent by.
 *
 * The inverse of the alias table: an anchor in, the transport ids that resolve to
 * it out. An anchor is deliberately opaque and deliberately not an address —
 * `ke:1sqlkux` is who someone IS — so anything that must actually reach them in
 * the world has to come back through here.
 *
 * Two callers now, which is why it is a function and not inline: the outbox, so a
 * message addressed to a referent can be delivered, and the agency's dispatch, so
 * a host asked to act on a referent knows which of its own ids that is. Both are
 * the mind reaching OUT; nothing here lets a surface name someone to the mind.
 *
 * Sorted, so a recorded run and its replay produce the same list (R2).
 */
export function addressesOf( entities: ReadonlyMap<string, EntityLike>, referentId: string ): string[] {
  const aliases = readAliases( entities )
  return [ ...aliases.entries() ]
    .filter( ( [ , canonical ] ) => canonical === referentId )
    .map( ( [ alias ] ) => alias )
    .sort()
}

/**
 * The route to use when the mind has expressed no preference.
 *
 * A DEFAULT, not a decision. Where to say something is the mind's call, made
 * from the circumstances it can now see; this only answers "nothing was chosen
 * and the words must still go somewhere" — the case where the alternative is
 * dropping the message.
 *
 * Where only they hear it, else wherever comes first (`handlesOf`: where they last
 * spoke). A live Will lost a promised follow-up into a public channel precisely
 * because its fallback ranked "where I last saw them" above "where they talk to me".
 */
export function defaultHandle( handles: readonly Handle[] ): Handle | undefined {
  return handles.find( h => h.private ) ?? handles[0]
}

/**
 * Fold a newly-seen address into a person's handle list.
 *
 * Merges rather than appends: meeting someone again in a place already known is
 * not a new way to reach them, it is news about an existing one. Pure — returns
 * a fresh array, so a caller writing it back through `setEntity` cannot
 * accidentally share a mutable reference with frozen state.
 */
export function withHandle( handles: readonly Handle[], next: Handle ): Handle[] {
  const out = handles.filter( h => h.keid !== next.keid )
  const old = handles.find( h => h.keid === next.keid )
  out.push( old ? { ...old, ...next,
    tags: [ ...new Set([ ...( old.tags ?? [] ), ...( next.tags ?? [] ) ]) ],
  } : next )
  return out.sort( ( a, b ) => ( a.keid < b.keid ? -1 : a.keid > b.keid ? 1 : 0 ) )
}
