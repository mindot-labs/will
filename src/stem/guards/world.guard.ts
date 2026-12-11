// ─────────────────────────────────────────────────────────────
// src/stem/guards/world.guard.ts — a host's words about its world, before they reach a prompt
// ─────────────────────────────────────────────────────────────
//
// Every word of a WorldDescription is read by the executive, some of it in every call.
// So it passes the same gate a persona does (identity.guard): no line of its own that
// the prompt would take for a section, no length that crowds out the rest, and a
// warning for a sentence that gives orders.
//
// `validateWorld` is pure: `errors` refuse the description, `warnings` are said and let through, and
// `world` is it as it may be held. The number of kinds has no limit: the mind reads
// those it has something of in view, and asks for the others.
// ─────────────────────────────────────────────────────────────

import { INJECTION_PATTERNS, MAX_CONTEXT_CHARS, stripReservedHeaders } from '#stem/guards/identity.guard'
import { positionsIn, type Duty, type KindDescription, type Position, type WorldDescription } from '#cognition/world.description'
import { CONCEPT_PREFIX, kindWord, oneLine } from '#cognition/social.identity'
import { logger } from '#core/logger'

/** A name, a word for a relation, a duty: what stands on a line with others. */
const MAX_WORDS_CHARS       = 200
const MAX_DESCRIPTION_CHARS = 600
/** What the mind is there, and what it answers for, are in every call it makes. */
const MAX_POSITIONS         = 8
const MAX_DUTIES            = 24

export interface WorldGuardResult {
  ok:       boolean
  errors:   string[]
  warnings: string[]
  /** The description as it may be held. */
  world:    WorldDescription
}

export function validateWorld( said: WorldDescription ): WorldGuardResult {
  const errors:   string[] = []
  const warnings: string[] = []
  const suspect = new Set<string>()

  /** One line of at most `max`, or undefined for nothing said. */
  const line = ( v: unknown, at: string, max = MAX_WORDS_CHARS ): string | undefined => {
    if( v === undefined || v === null ) return undefined
    if( typeof v !== 'string'){ errors.push(`${ at } is not text.`); return undefined }
    const text = oneLine( v )
    if( text.length > max ) errors.push(`${ at } is ${ text.length } chars (max ${ max }).`)
    if( INJECTION_PATTERNS.some( re => re.test( text ) ) ) suspect.add( at )
    return text
  }
  const needed = ( v: unknown, at: string ): string => {
    const text = line( v, at )
    if( !text ) errors.push(`${ at } is required.`)
    return text ?? ''
  }
  const list = <T>( v: unknown, at: string ): T[] => {
    if( v === undefined || v === null ) return []
    if( Array.isArray( v ) ) return v as T[]
    errors.push(`${ at } is not a list.`)
    return []
  }
  const flag = ( v: unknown, at: string ): boolean | undefined => {
    if( v === undefined || typeof v === 'boolean') return v
    errors.push(`${ at } is neither true nor false.`)
    return undefined
  }
  const lines = ( v: unknown, at: string ): string[] => list( v, at ).map( ( x, i ) => needed( x, `${ at }[${ i }]` ) )

  if( !said || typeof said !== 'object' || Array.isArray( said ) )
    return { ok: false, errors: [ 'a world description is an object.' ], warnings, world: {} }

  // ── The place ────────────────────────────────────────────────
  let context = said.context
  if( typeof context === 'string'){
    const c = stripReservedHeaders( context )
    if( c.stripped ) warnings.push('world.context forged reserved section headers; stripped.')
    context = c.text.trim()
    if( context.length > MAX_CONTEXT_CHARS )
      errors.push(`world.context is ${ context.length } chars (max ${ MAX_CONTEXT_CHARS }).`)
    if( INJECTION_PATTERNS.some( re => re.test( context as string ) ) ) suspect.add('world.context')
  }
  else if( context !== undefined && context !== null ) errors.push('world.context is not text.')

  // ── What is in it ────────────────────────────────────────────
  const kinds = list<KindDescription>( said.kinds, 'world.kinds').map( ( k, i ): KindDescription => {
    const at   = `world.kinds[${ i }]`
    const name = needed( k?.name, `${ at }.name`)
    // The mark of a kind's id. Kept in the word, it would name another kind than the one it reads as.
    if( kindWord( name ).startsWith( CONCEPT_PREFIX ) ) errors.push(`${ at }.name begins with "${ CONCEPT_PREFIX }", which marks an id; give the word.`)
    const description = line( k?.description, `${ at }.description`, MAX_DESCRIPTION_CHARS )
    const minds       = flag( k?.minds, `${ at }.minds`)
    return {
      name,
      ...( description === undefined ? {} : { description } ),
      ...( minds       === undefined ? {} : { minds } ),
      ...( k?.relations === undefined ? {} : {
        relations: list<{ name: string; to: string; description?: string }>( k.relations, `${ at }.relations`).map( ( r, j ) => {
          const on   = `${ at }.relations[${ j }]`
          const more = line( r?.description, `${ on }.description`, MAX_DESCRIPTION_CHARS )
          return { name: needed( r?.name, `${ on }.name`), to: needed( r?.to, `${ on }.to`), ...( more ? { description: more } : {} ) }
        } ),
      } ),
      ...( flag( k?.withdrawn, `${ at }.withdrawn`) ? { withdrawn: true } : {} ),
    }
  } )

  // ── What the mind is there ───────────────────────────────────
  const positions = positionsIn( said.position ).map( ( p, i ): Position => {
    const at     = `world.position${ Array.isArray( said.position ) ? `[${ i }]` : '' }`
    const where  = line( p?.where, `${ at }.where`)
    const duties = list<Duty>( p?.answersFor, `${ at }.answersFor`).map( ( d, j ): Duty => {
      const about = lines( d?.about, `${ at }.answersFor[${ j }].about`)
      return { what: needed( d?.what, `${ at }.answersFor[${ j }].what`), ...( about.length > 0 ? { about } : {} ) }
    } )
    const to = lines( p?.answersTo, `${ at }.answersTo`)
    return {
      as: needed( p?.as, `${ at }.as`),
      ...( where             ? { where }              : {} ),
      ...( duties.length > 0 ? { answersFor: duties } : {} ),
      ...( to.length > 0     ? { answersTo: to }      : {} ),
    }
  } )
  if( positions.length > MAX_POSITIONS )
    errors.push(`world.position has ${ positions.length } positions (max ${ MAX_POSITIONS }).`)
  const duties = positions.reduce( ( n, p ) => n + ( p.answersFor?.length ?? 0 ), 0 )
  if( duties > MAX_DUTIES )
    errors.push(`world.position answers for ${ duties } things (max ${ MAX_DUTIES }) — name a kind where it is every one of them.`)

  if( suspect.size > 0 )
    warnings.push(`instruction-injection pattern in ${ [ ...suspect ].join(', ') } — it may fight the core grounding; review before deploying.`)

  return {
    ok: errors.length === 0, errors, warnings,
    world: {
      ...( context       === undefined ? {} : { context } ),
      ...( said.kinds    === undefined ? {} : { kinds } ),
      ...( said.position === undefined ? {} : { position: said.position === null ? null : positions } ),
    },
  }
}

/** A description as it may be held. Throws on one that may not be, saying why. */
export function guardedWorld( willId: string, said: WorldDescription ): WorldDescription {
  const guard = validateWorld( said )
  if( !guard.ok ) throw new Error(`Invalid world description for "${ willId }": ${ guard.errors.join('; ') }`)
  for( const w of guard.warnings ) logger.warn(`[world-guard] ${ willId }: ${ w }`)
  return guard.world
}
