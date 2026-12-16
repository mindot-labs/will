// ─────────────────────────────────────────────────────────────
// src/stem/tracts/body.door.ts
// ─────────────────────────────────────────────────────────────
//
// The stem's side of the body (energy note, E7). A host declares at launch
// the body its Will has: none (the default: no fatigue), the reserves that
// limit it, or the simulated countdown. Readings of declared reserves come in
// through the stem's door on the `body` channel, or in an effector's ack (E8),
// and nothing else may move the body: every check of what may is here.
//
// The stem may read a battery or the wall; cognition may not (R2). A replay
// hands back the recorded readings at the ticks they reached the mind.
// ─────────────────────────────────────────────────────────────

/** `WillConfig.energy`: the body a Will has, and whether a simulated one may collapse. */
export interface WillEnergy {
  /**
   * Absent: no body, so no fatigue. `simulated`: the countdown that tires and
   * rests. `reserves`: what limits this Will, by name, each 0 to 1 as it is at
   * launch; energy is the lowest of them.
   */
  body?:     'simulated' | { reserves: Record<string, number> }
  /**
   * A simulated body only (E3). `true` (the default) may collapse into forced
   * rest at energy 1; `false` never does, and energy floors at critical;
   * `{ minGapSeconds }` collapses at most once in that span.
   */
  collapse?: boolean | { minGapSeconds: number }
}

const RESERVE_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/

/** The reserve names a Will declared. Empty with none. */
export function declaredReserves( energy: WillEnergy | undefined ): ReadonlySet<string> {
  const body = energy?.body
  return new Set( body && body !== 'simulated' ? Object.keys( body.reserves ) : [] )
}

/** Why a reading may not reach the mind, or null when it may. */
export function refuseReading( energy: WillEnergy | undefined, reserves: Record<string, unknown> ): string | null {
  const declared = declaredReserves( energy )
  for( const [ name, level ] of Object.entries( reserves ) ){
    if( !declared.has( name ) )
      return `"${name}" is not a reserve this Will declared`
    if( typeof level !== 'number' || !( level >= 0 && level <= 1 ) )
      return `reserve "${name}" must be a level from 0 to 1, not ${String( level )}`
  }
  return null
}

/** An energy as given, checked: refused here rather than felt wrongly. */
export function resolveEnergy( energy: WillEnergy ): void {
  const { body, collapse } = energy

  if( body !== undefined && body !== 'simulated'){
    const names = Object.keys( body?.reserves ?? {} )
    if( names.length === 0 )
      throw new Error('energy.body.reserves must declare at least one reserve')
    const bad = names.find( n => !RESERVE_NAME.test( n ) )
    if( bad !== undefined )
      throw new Error(`energy.body.reserves: "${bad}" is not a reserve name (a letter, then letters, digits, _ or -)`)
    const refused = refuseReading( energy, body.reserves )
    if( refused ) throw new Error(`energy.body.reserves: ${refused}`)
  }

  if( collapse !== undefined && collapse !== false && body !== 'simulated')
    throw new Error('energy.collapse applies to a simulated body only: no other body collapses of itself')
  if( typeof collapse === 'object' && !( Number.isFinite( collapse.minGapSeconds ) && collapse.minGapSeconds > 0 ) )
    throw new Error(`energy.collapse.minGapSeconds must be a positive number of seconds, not ${collapse.minGapSeconds}`)
}

/** What `engine-config-energy` is seeded with: the body's kind and its collapse policy, as numbers. */
export function energyParams( energy: WillEnergy | undefined ): { simulated: number, collapse: number, collapseMinGapSeconds: number } {
  const collapse = energy?.collapse
  return {
    simulated:             energy?.body === 'simulated' ? 1 : 0,
    collapse:              collapse === false ? 0 : 1,
    collapseMinGapSeconds: typeof collapse === 'object' ? collapse.minGapSeconds : 0,
  }
}
