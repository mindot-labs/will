// ─────────────────────────────────────────────────────────────
// src/cognition/senses/about.ts  —  what a signal is about
// ─────────────────────────────────────────────────────────────
//
// A host sent `{ delivery: 'D-9', status: 'late' }` from a source called `erp`, and the
// mind came to know the source: six signals about six deliveries made one dossier, of the
// webhook, better known each time (ONTOLOGY §3.5). Who sent a thing and what it is about
// are two questions, and only the host can answer the second without guessing at the
// names of its own fields. So it may say, with the id it already has.
//
// Everything here is the host's word, and may be a stranger's: each part of it is put on
// one line, and an entry that names nothing is dropped and said so. The signal itself is
// never refused for it.
// ─────────────────────────────────────────────────────────────

import { logger } from '#core/logger'
import { isConceptId, oneLine } from '#cognition/social.identity'

/** One thing a signal is about, as its host names it (ONTOLOGY §4.4). */
export interface SignalReferent {
  /**
   * The host's own id for it, namespaced as a speaker's is: `erp:D-9`, `gh:bed-3`. The host
   * vouches for it: the same id is the same thing, and two ids are two things whatever
   * they are called. Only the mind can find that two of them are one.
   */
  id:    string
  /** What kind of thing it is, in the host's word: `delivery`, `bed`. */
  is?:   string
  /** What it is called, when it has a name. */
  name?: string
  /** The part it plays in this signal: `supplier`, `where`. Shown to the mind, and never taken for a relation. */
  as?:   string
}

const said = ( v: unknown ): string => typeof v === 'string' ? oneLine( v ) : ''

/**
 * What a signal is about, each once for each part it plays, read off whatever a host sent
 * (an MCP tool, a wire envelope and an entity's metadata are all untyped). Undefined when
 * it is about nothing, which is every signal from a host that does not say.
 *
 * The mind itself is never one of them, and neither is a kind: `co:valve` is an idea the
 * mind holds, and nothing in the world.
 */
export function asAbout( raw: unknown ): SignalReferent[] | undefined {
  if( raw === undefined || raw === null ) return undefined

  const given = Array.isArray( raw ) ? raw : [ raw ]
  const about = new Map<string, SignalReferent>()
  let   lost  = 0

  for( const entry of given as Array<Partial<Record<keyof SignalReferent, unknown>> | null | undefined> ){
    const id = said( entry?.id )
    if( !id || isConceptId( id ) ){ lost++; continue }
    if( id === 'agent-self') continue

    const [ is, name, as ] = [ said( entry!.is ), said( entry!.name ), said( entry!.as ) ]
    about.set( JSON.stringify( [ id, as ] ), { id, ...( is ? { is } : {} ), ...( name ? { name } : {} ), ...( as ? { as } : {} ) } )
  }

  if( lost > 0 )
    logger.warn(`[senses] ${ lost } of ${ given.length } things a signal was said to be about had no usable id, and were left out — each needs { id: 'host:its-own-id' }`)
  return about.size > 0 ? [ ...about.values() ] : undefined
}

/**
 * What a kept record says it was about, or nothing: a percept, the working-memory item that
 * holds one, or the episode it became. It was read by `asAbout` when it arrived.
 */
export function aboutOf( record: unknown ): SignalReferent[] | undefined {
  const r    = ( record && typeof record === 'object' ? record : {} ) as Record<string, unknown>
  const held = r['content'] && typeof r['content'] === 'object' ? aboutOf( r['content'] ) : undefined
  return held ?? [ r['regarding'], r['about'] ].find( ( a ): a is SignalReferent[] =>
    Array.isArray( a ) && a.length > 0 && a.every( x => typeof x?.id === 'string') )
}

/**
 * What a signal is about, as the mind reads it, on one line:
 * *Cement delivery (delivery, erp:D-9); supplier: Delta (erp:S-4); where: the shed (gh:shed)*.
 * '' for nothing. The one place it is put into words.
 */
export function sayAbout( about: readonly SignalReferent[] | undefined ): string {
  return ( about ?? [] ).map( a => {
    const what = a.name ? `${ a.name } (${ a.is ? `${ a.is }, ` : '' }${ a.id })` : `${ a.is ? `${ a.is } ` : '' }${ a.id }`
    return `${ a.as ? `${ a.as }: ` : '' }${ what }`
  } ).join('; ')
}
