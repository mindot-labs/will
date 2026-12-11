// ─────────────────────────────────────────────────────────────
// tests/unit/social.identity.test.ts
// ─────────────────────────────────────────────────────────────
/**
 * Who someone IS, separated from where to find them.
 *
 * A `keid` was minted by the transport — `discord:${author.id}` — so identity WAS
 * the address and whichever channel spoke first won the right to name the person.
 * Twenty-two files key off a keid, so one human met on two channels was two
 * people to reputation, theory-of-mind, attachment and the PMA, with no way to
 * notice and no way to say so.
 *
 * It also made "how should I reach them?" unaskable: there was one id and it WAS
 * a route. Live, a follow-up promised in a DM went out to a public channel,
 * because the roster's "where did I last see them" is not the question
 * "where did I promise this".
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  REFERENT_PREFIX, isReferentId, mintReferentId, readAliases, canonicalOf,
  resolveKeid, nameOf, namesOf, handlesOf, defaultHandle, withHandle, type Handle,
} from '#cognition/social.identity'
import { KnownEntityTracker } from '#faculties/known.entity.tracker'

interface E { type: string; metadata?: Record<string, unknown> }
const world = ( ...rows: Array<[ string, E ]> ): Map<string, E> => new Map( rows )

const dossier = ( keid: string, extra: Record<string, unknown> = {} ): [ string, E ] =>
  [ `ke-${ keid }`, { type: 'known-entity', metadata: { keid, ...extra } } ]
const alias = ( a: string, canon: string ): [ string, E ] =>
  [ `kea-${ a }`, { type: 'known-entity-alias', metadata: { aliasKeid: a, canonicalKeid: canon } } ]

// ── the anchor ───────────────────────────────────────────────

describe('a referent id is an identity, never a route', () => {
  it('is recognisable as an anchor', () => {
    expect( isReferentId( mintReferentId('discord:123') ) ).toBe( true )
    expect( isReferentId('discord:123') ).toBe( false )
    expect( mintReferentId('discord:123').startsWith( REFERENT_PREFIX ) ).toBe( true )
  } )

  it('mints identically for the same first sighting — a replay must match', () => {
    // R2: a counter would drift the moment two runs met people in a different
    // order, and a clock or RNG would never match at all.
    expect( mintReferentId('discord:1019376031150379101') ).toBe( mintReferentId('discord:1019376031150379101') )
  } )

  it('mints differently for different referents', () => {
    expect( mintReferentId('discord:111') ).not.toBe( mintReferentId('discord:222') )
  } )

  it('is opaque — the route cannot be read back out of it', () => {
    // The moment an id reads as `ke:discord:123`, something downstream starts
    // parsing it back into a route and the whole separation quietly stops holding.
    const id = mintReferentId('discord:1019376031150379101')
    expect( id ).not.toContain('discord')
    expect( id ).not.toContain('1019376031150379101')
  } )
} )

// ── one resolver, because there were two and they disagreed ──

describe('resolving anything the mind might name', () => {
  const PID = mintReferentId('discord:111')
  const w = world(
    dossier( PID, { name: 'Fabrice', handles: [
      { keid: 'discord:111', private: true }, { keid: 'whatsapp:999', private: true },
    ] } ),
    alias('discord:111', PID ),
    alias('whatsapp:999', PID ),
  )

  it('resolves the anchor itself', () => {
    expect( resolveKeid( w, PID ) ).toBe( PID )
  } )

  it('resolves a transport address to the someone behind it', () => {
    expect( resolveKeid( w, 'discord:111') ).toBe( PID )
    expect( resolveKeid( w, 'whatsapp:999') ).toBe( PID )
  } )

  it('resolves the SAME someone from two different channels', () => {
    // The whole point. One human met twice was two people to every faculty that
    // keys off a keid — reputation, theory-of-mind, attachment, the PMA.
    expect( resolveKeid( w, 'discord:111') ).toBe( resolveKeid( w, 'whatsapp:999') )
  } )

  it('resolves a learned name', () => {
    expect( resolveKeid( w, 'Fabrice') ).toBe( PID )
    expect( resolveKeid( w, 'fabrice') ).toBe( PID )
  } )

  it('returns nothing for someone it has never met — it does not invent a referent', () => {
    // `resolveKnownEntity` returning undefined is how the executive learns it
    // named someone unreachable, which it now reports rather than swallowing.
    expect( resolveKeid( w, 'Someone Else') ).toBeUndefined()
    expect( resolveKeid( w, '') ).toBeUndefined()
  } )

  it('resolves an alias whose dossier was absorbed by a recognition merge', () => {
    // `_recognise` deletes the absorbed dossier and leaves only the redirect, so
    // a reference to the old id has nothing to match on — and the OLD resolver
    // never read the alias table, so willing a reach-out to that person resolved
    // to nothing and the intention evaporated silently.
    const merged = world( dossier( PID, { name: 'Fabrice' } ), alias('discord:legacy', PID ) )
    expect( resolveKeid( merged, 'discord:legacy') ).toBe( PID )
  } )

  it('survives a cyclic alias table rather than hanging', () => {
    const bad = world( dossier('a'), alias('a', 'b'), alias('b', 'a') )
    expect( () => resolveKeid( bad, 'a') ).not.toThrow()
  } )

  it('follows a chain of aliases to the anchor', () => {
    const chain = readAliases( world( alias('x', 'y'), alias('y', PID ) ) )
    expect( canonicalOf( chain, 'x') ).toBe( PID )
  } )

  it('never substitutes a placeholder for an unlearned name', () => {
    // A keid leaking here had the mind addressing `discord:1019376031150379101`
    // by name; a default would have it addressing the wrong person by the wrong one.
    expect( nameOf( world( dossier('p:1') ), 'p:1') ).toBeUndefined()
    expect( nameOf( world( dossier('p:1', { name: '  ' }) ), 'p:1') ).toBeUndefined()
    // Asked of everyone at once, it is the same answer.
    expect( [ ...namesOf( world( dossier('p:1', { name: '  ' }), dossier('p:2'), dossier('p:3', { name: ' Ines ' }) ) ) ] ).toEqual( [ [ 'p:3', 'Ines' ] ] )
  } )
} )

// ── handles: the routes, with the circumstances attached ─────

describe('the ways the mind knows to reach someone', () => {
  const PID = mintReferentId('discord:111')
  const withHandles = ( hs: Handle[] ) => world( dossier( PID, { handles: hs } ) )

  it('holds every route, rather than discarding all but one', () => {
    // The recognition merge USED to absorb an alias and delete its dossier,
    // keeping only a redirect — so the mind concluded "same person" and threw
    // away the second way to reach them. Choosing a route was impossible by
    // construction, because there was only ever one left.
    const hs = handlesOf( withHandles([
      { keid: 'discord:dm:1', private: true }, { keid: 'discord:room:9', private: false },
    ]), PID )
    expect( hs.map( h => h.keid ).sort() ).toEqual([ 'discord:dm:1', 'discord:room:9' ])
  } )

  it('orders by where they last spoke, and then the same for everyone', () => {
    const seen = ( ...hs: Handle[] ) => handlesOf( withHandles( hs ), PID ).map( h => h.keid )
    expect( seen( { keid: 'a', lastSeenTick: 100 as never }, { keid: 'b', lastSeenTick: 900 as never }, { keid: 'c' } ) ).toEqual( [ 'b', 'a', 'c' ] )
    expect( seen( { keid: 'b' }, { keid: 'a' } ) ).toEqual( [ 'a', 'b' ] )
  } )

  it('goes to the private one when nothing was chosen, wherever they spoke last', () => {
    const chosen = defaultHandle([
      { keid: 'room', private: false, lastSeenTick: 900 as never },
      { keid: 'dm',   private: true,  lastSeenTick: 120 as never },
    ])
    expect( chosen?.keid ).toBe('dm')
  } )

  it('reads the words a chat application gave them, as they were saved before', () => {
    const saved = [ { keid: 'a', kind: 'dm', lastSeenTick: 5 }, { keid: 'b', kind: 'room' }, { keid: 'c', kind: 'unknown' } ]
    expect( handlesOf( withHandles( saved as never ), PID ) ).toEqual( [ { keid: 'a', private: true, lastSeenTick: 5 }, { keid: 'b', private: false }, { keid: 'c' } ] )
  } )

  it('still answers when the only way is one others can hear — dropping the message is worse', () => {
    const chosen = defaultHandle([ { keid: 'room', private: false } ])
    expect( chosen?.keid ).toBe('room')
  } )

  it('has nothing to offer for someone with no known route', () => {
    expect( defaultHandle([]) ).toBeUndefined()
    expect( handlesOf( world( dossier('p:1') ), 'p:1') ).toEqual([])
  } )

  it('is a DEFAULT and not a decision — a room can be chosen over a DM', () => {
    // Which room to speak in is the mind's call, made from circumstances it can
    // now see. This only covers "nothing was chosen and the words must still go
    // somewhere", so it must never be the only path to a room.
    const hs = handlesOf( withHandles([
      { keid: 'room', private: false, lastSeenTick: 500 as never },
      { keid: 'dm',   private: true },
    ]), PID )
    expect( hs.map( h => h.keid ) ).toContain('room')
  } )
} )

describe('folding a fresh sighting into what is already known', () => {
  it('updates an existing route rather than stacking a duplicate', () => {
    const out = withHandle([ { keid: 'discord:dm:1', private: true, lastSeenTick: 10 as never } ],
                            { keid: 'discord:dm:1', private: true, lastSeenTick: 50 as never } )
    expect( out ).toEqual( [ { keid: 'discord:dm:1', private: true, lastSeenTick: 50, tags: [] } ] )
  } )

  it('never lets a fresh sighting erase evidence already held', () => {
    // Met there again on a channel that did not say whether others could hear:
    // not grounds to forget that they could, or which place it is.
    const out = withHandle([ { keid: 'r', private: false, place: 'ke:r' } ], { keid: 'r', lastSeenTick: 99 as never } )
    expect( out ).toEqual( [ { keid: 'r', private: false, place: 'ke:r', lastSeenTick: 99, tags: [] } ] )
  } )

  it('adds a genuinely new route', () => {
    const out = withHandle([ { keid: 'a', private: true } ], { keid: 'b', private: false } )
    expect( out.map( h => h.keid ) ).toEqual([ 'a', 'b' ])
  } )

  it('unions tags instead of replacing them', () => {
    const out = withHandle([ { keid: 'a', private: true, tags: [ 'work' ] } ],
                            { keid: 'a', private: true, tags: [ 'urgent' ] } )
    expect( out[0]!.tags!.sort() ).toEqual([ 'urgent', 'work' ])
  } )

  it('returns a fresh array — frozen state must never share a mutable reference', () => {
    const original: Handle[] = [ { keid: 'a', private: true } ]
    const out = withHandle( original, { keid: 'b', private: false } )
    expect( out ).not.toBe( original )
    expect( original ).toHaveLength( 1 )
  } )

  it('orders deterministically, so two runs write byte-identical state', () => {
    const a = withHandle( withHandle([], { keid: 'z', private: true } ), { keid: 'a', private: false } )
    const b = withHandle( withHandle([], { keid: 'a', private: false } ), { keid: 'z', private: true } )
    expect( a.map( h => h.keid ) ).toEqual( b.map( h => h.keid ) )
  } )
} )

// ── the two seats that make it visible ───────────────────────

describe('the room a message was addressed in survives the edge', () => {
  const read = ( p: string ): string => readFileSync( join( process.cwd(), 'src', p ), 'utf8')

  it('Discord stops discarding isDM', () => {
    // Computed on every inbound since this bridge shipped, used only to pick a
    // roster field. It is the one fact that makes a room the right or wrong place
    // to say something — and a follow-up promised in a DM went out to #general.
    expect( read('surface/channels/discord.ts') ).toMatch( /direct: isDM/ )
  } )

  it('WhatsApp distinguishes a group from a one-to-one chat', () => {
    expect( read('surface/channels/whatsapp.ts') ).toMatch( /@g\.us/ )
  } )

  it('carries it through the SDK boundary without inventing a default', () => {
    // Undefined is honestly different from false: an unknown room is not known to
    // be public, and defaulting would have the mind treat every unlabelled thread
    // as safe to speak in.
    const sdk = read('surface/sdk/will.ts')
    expect( sdk ).toMatch( /direct\?: boolean/ )
    expect( sdk ).toMatch( /stimulus\.direct !== undefined/ )
  } )

  it.each( [ [ true, { private: true } ], [ false, { private: false } ], [ undefined, {} ] ] )( 'reaches the dossier as it was said: direct %s', async ( direct, said ) => {
    const t = new KnownEntityTracker()
    t.onCognitiveEvent( { type: 'senses.audition.percept', salience: 0.5, payload: { domain: 'audition', sourceEntityId: 'web:42', raw: { threadId: 'web:t1', direct } } } as never )
    await t.react( 1000 as never, 5 as never, { tick: 5, entities: new Map(), metrics: new Map() } as never, {} as never )
    const [ handle ] = t.getDossier('web:42')!.handles
    expect( handle ).toMatchObject( { keid: 'web:t1', lastSeenTick: 5, ...said } )
    expect( 'private' in handle! ).toBe( direct !== undefined )
    // Others can hear it: it is a place, with a dossier of its own, and the handle says which.
    expect( handle!.place ).toBe( direct === false ? t.getDossier('web:t1')!.keid : undefined )
    if( direct !== false ) expect( t.getDossier('web:t1') ).toBeUndefined()
  } )
} )

describe('an anchor is translated to somewhere the world can be spoken to', () => {
  const read = ( p: string ): string => readFileSync( join( process.cwd(), 'src', p ), 'utf8')

  it('translates at the ONE seam both send paths cross', () => {
    // ProactiveCommunicator.enqueue() and AuditionEngine.enqueueReply() both
    // funnel through OutboxWriter. Doing it in each would mean doing it twice and
    // getting it wrong once.
    expect( read('stem/tracts/outbox.writer.ts') ).toContain('attachRouting')
    expect( read('stem/mind.ts') ).toContain('outboxWriter.attachRouting(')
  } )

  it('lets a chosen room WIN over the fallback', () => {
    // A reply answers into the thread it was asked in. The mind picking a room is
    // a decision; the handle default only covers "it made none", and the
    // alternative to the fallback is dropping the message.
    const w = read('stem/tracts/outbox.writer.ts')
    expect( w ).toMatch( /const thread = row\.threadId \?\? routed\?\.threadId/ )
  } )

  it('leaves an address alone — only an anchor needs translating', () => {
    expect( read('stem/mind.ts') ).toMatch( /if\( !isReferentId\( targetEntityId \) \) return null/ )
  } )

  it('never drops a message for want of a handle', () => {
    // Returning null falls through to the row as written, so the bridge's own
    // roster fallback still applies. Silence would be the worse failure.
    const m = read('stem/mind.ts')
    expect( m ).toMatch( /if\( !address \) return null/ )
  } )

  it('picks an address on the same platform as the room', () => {
    // Otherwise a reply in a Discord thread could be addressed to a WhatsApp
    // handle — the exact confusion the anchor exists to make impossible.
    expect( read('stem/mind.ts') ).toMatch( /a\.startsWith\(`\$\{ scheme \}:`\)/ )
  } )
} )

// ── an identity the heuristic is not entitled to settle ──────

describe('two records of one someone, both established', () => {
  const read = ( p: string ): string => readFileSync( join( process.cwd(), 'src', p ), 'utf8')
  const tracker = read('cognition/faculties/known.entity.tracker.ts')

  it('does not loosen the guard — fusing two real people is the dangerous direction', () => {
    // Absorbing an established relationship would take a real person's whole
    // history with them. The heuristic must keep refusing.
    expect( tracker ).toContain('RECOGNITION_MERGE_MAX_ENCOUNTERS')
  } )

  it('keeps the near-miss as a DOUBT instead of dropping it silently', () => {
    // The whole failure: a blocked merge vanished, so the same human
    // well-established on two channels stayed two people permanently and nothing
    // anywhere recorded that it had nearly noticed.
    expect( tracker ).toContain('suspectedSameAs')
  } )

  it('says nothing when concurrency already answered the question', () => {
    // Two people talking at once are two people. That is evidence AGAINST, not
    // insufficient evidence FOR, and there is nothing to wonder about.
    // Ordering is the assertion: the concurrency bail comes BEFORE the block that
    // records a doubt, so two concurrent interlocutors produce no suspicion at all
    // rather than one the mind then has to carry around and rule out.
    const bail  = tracker.indexOf('RECOGNITION_CONCURRENCY_WINDOW ) continue')
    const doubt = tracker.indexOf('a.suspectedSameAs = [')
    expect( bail ).toBeGreaterThan( 0 )
    expect( doubt ).toBeGreaterThan( bail )
  } )

  it('shows the mind the doubt, as a question and not a conclusion', () => {
    const factory = read('cognition/faculties/executive.engine/prompt.factory.ts')
    expect( factory ).toContain('this may be the same someone under another handle')
    expect( factory ).toContain('I do not know')
  } )

  it('lets the MIND settle it, doing what the heuristic will not', () => {
    // It has evidence a name-match does not — usually that somebody just told it.
    expect( tracker ).toMatch( /if\( u\.sameAs \)/ )
    expect( read('cognition/faculties/executive.engine/types.ts') ).toMatch( /sameAs\?:\s+string/ )
    // Both seats hand over the whole update by the one function (facts.have-subjects has it driven).
    expect( read('cognition/faculties/executive.engine/commands.ts') ).toContain('publishLearned(')
    expect( read('cognition/faculties/executive.engine/facet.ts') ).toContain('publishLearned(')
  } )

  it('fuses through ONE implementation, however it was concluded', () => {
    // "These are the same person" must mean the same thing whichever decided it.
    // Only who is ENTITLED to decide differs.
    expect( tracker ).toContain('private _fuse(')
    expect( tracker ).toMatch( /this\._fuse\( canon, alias, commands \)/ )
    expect( tracker ).toMatch( /this\._fuse\( d, other, commands \)/ )
  } )

  it('repoints every address at the survivor, or the person re-forks on the next message', () => {
    const body = tracker.slice( tracker.indexOf('private _fuse('), tracker.indexOf('private _resolution') )
    expect( body ).toMatch( /if\( c === alias\.keid \) this\._aliases\.set\( a, canon\.keid \)/ )
  } )

  it('clears the doubt once it is answered', () => {
    const body = tracker.slice( tracker.indexOf('private _fuse('), tracker.indexOf('private _resolution') )
    expect( body ).toContain('suspectedSameAs = settled')
  } )
} )

// ── one id space, or the loop cannot close ───────────────────

describe('the two send paths name their target differently, and it must not matter', () => {
  const read = ( p: string ): string => readFileSync( join( process.cwd(), 'src', p ), 'utf8')

  it('the master resolves through THE resolver, not a private scan', () => {
    // `resolveKnownEntity` matched an exact keid or an exact name and consulted no
    // alias table. Once dossiers were keyed by an anchor, naming someone by the
    // address they were met at matched nothing and the intention evaporated —
    // the exact failure that function's own logging exists to make visible.
    expect( read('cognition/faculties/executive.engine/commands.ts') )
      .toMatch( /return resolveKeid\( state\.entities as never, target \)/ )
  } )

  it('an answer closes a turn whichever path sent it', () => {
    // A REPLY is addressed to the transport id the percept arrived with; a
    // PROACTIVE message to the anchor the executive resolved. Same someone, two
    // id spaces — matched raw, an answer to one could never close the other, and
    // every proactive message would age out as ignored while the person was
    // actively replying.
    const aim = read('cognition/agency/conversation.aim.ts')
    expect( aim ).toMatch( /targetEntityId:\s+canonicalOf\( aliases, target \)/ )
    expect( aim ).toMatch( /const source = canonicalOf\( aliases, raw \)/ )
  } )
} )
