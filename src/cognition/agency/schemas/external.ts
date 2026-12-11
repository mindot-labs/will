// ─────────────────────────────────────────────────────────────
// src/agency/schemas/external.ts  —  host-owned domain effectors
// ─────────────────────────────────────────────────────────────
//
// A host (game engine, app, robot) declares the domain effectors its world
// supports — `move`, `attack`, `trade`, `give`, `use`, … — via a profile's
// `effectors` list or the Will's `allowedGenericEffectors`. This turns those
// declarations into enactable MotorSchemas so they enter the agency loop like
// anything else: the AffordanceSynthesizer surfaces them in the field, the
// ActionSelector competes them, and the MotorSchemaExecutor routes the chosen
// one to the host via the `external` enaction mode (emitted now, acked later,
// the result returning as reafference the Will learns from).
//
// Excluded: the communication surface (listen/talk/text/gesture/broadcast),
// which is governed by AccessGrants + the ProactiveCommunicator; and any name
// that shadows an innate stance (the innate floor already provides it).
//
// Binding: a declaration chooses. `binds: 'none'` (the default) is objectless —
// the Will chooses the act and the host resolves the target. `binds: 'someone'`
// binds the schema against each known-entity with a mind, `'something'` against
// each without one, and the bound target reaches the host as `ctx.targetEntityId`;
// the synthesizer never crosses them, and offers neither on one not settled. `of` narrows
// it to kinds, and then one not settled is offered it too: it is a delivery, whatever
// else a delivery is.
//
// What is still open is FIELD WIDTH, not binding: objectless schemas land on the
// always-offered floor, so a host declaring a large catalog emits every one of
// them every tick — and an ability that cannot run with empty arguments is
// offered anyway, chosen without them, and learned as a failure. See
// .TODO/CUSTOM_ABILITY_WIRING.md (Phase 2+, "Field width").
// ─────────────────────────────────────────────────────────────

import { logger } from '#core/logger'
import { readBinding, bindsReferent, type MotorSchema, type EffectorDeclaration } from '#agency/types'
import { EXPLICIT_EFFECTORS } from '#agency/access.grants'
import { INNATE_SCHEMA_BY_ID } from '#agency/schemas/innate'
import { oneLine } from '#cognition/social.identity'

/** Default effort/energy demand for a host action when none is specified. */
const DEFAULT_EXTERNAL_COST = 0.15

const clamp = ( n: number, lo: number, hi: number ): number => n < lo ? lo : n > hi ? hi : n

/**
 * Build enactable MotorSchemas for a host's declared domain effectors. Comms
 * names and innate-shadowing names are filtered out; the rest become objectless,
 * `external`-tagged primitives that route to the host on enaction.
 *
 * A declaration may be a bare name (uniform prior) or an object carrying the
 * ability's meaning + intrinsic priors (`description`, `cost`, `valence`,
 * `preconditions`) — these seed the affordance so the ability competes with a
 * real effort/reward/gating profile instead of a flat default. Reafference
 * refines them from there.
 */
export function externalSchemas( effectors?: EffectorDeclaration[] | null ): MotorSchema[] {
  const seen = new Set<string>()
  const out:  MotorSchema[] = []

  for( const decl of effectors ?? [] ){
    const name = typeof decl === 'string' ? decl : decl?.name
    if( typeof name !== 'string' || name.length === 0 ) continue
    if( EXPLICIT_EFFECTORS.has( name ) )  continue   // communication — handled by AccessGrants
    if( INNATE_SCHEMA_BY_ID.has( name ) ) continue   // shadows an innate stance
    if( seen.has( name ) )                continue
    seen.add( name )

    const meta = typeof decl === 'string' ? null : decl
    // `percept` is the engine's own, so a host that declares it has declared nothing.
    const declared = readBinding( meta?.binds )
    const binds    = declared === 'percept' ? 'none' : declared
    const of       = [ ...new Set( ( meta?.of ?? [] ).filter( w => typeof w === 'string').map( oneLine ).filter( Boolean ) ) ]
    if( of.length > 0 && !bindsReferent( binds ) )
      logger.warn(`[agency] '${ name }' is for ${ of.join(', ') } and binds no target, so its kinds do nothing. Say binds: 'something' or 'someone' too.`)
    // Declared routing tags merged with the mandatory 'external'/'host' markers
    // (the executor routes on 'external'; dedup keeps the set clean).
    const tags = [ ...new Set( [ ...( meta?.tags ?? [] ), 'external', 'host' ] ) ]

    out.push({
      id:            name,
      kind:          'primitive',
      source:        'external',
      cost:          typeof meta?.cost === 'number' ? clamp( meta.cost, 0, 1 ) : DEFAULT_EXTERNAL_COST,
      binds,
      ...( of.length > 0 ? { of } : {} ),
      baseValence:   typeof meta?.valence === 'number' ? clamp( meta.valence, -1, 1 ) : 0,
      ...( meta?.preconditions ? { preconditions: meta.preconditions } : {} ),
      ...( meta?.description   ? { description:   meta.description   } : {} ),
      ...( meta?.requires?.length ? { requires: [ ...meta.requires ] } : {} ),
      tags,
    })
  }

  return out
}
