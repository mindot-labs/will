// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/executive.engine/config.ts
// ─────────────────────────────────────────────────────────────

import type { ReadonlySimulationState } from '#core/types'
import type { ExecutiveEngineConfig } from '#faculties/executive.engine/types'
import { readEffectiveParams } from '#cognition/persona.prior'

// ── Constants ────────────────────────────────────────────────

export const WORKSPACE_THRESHOLD = 0.4
export const BUFFER_SALIENCE_TRIGGER = 2.5
export const BUFFER_MAX_AGE_TICKS = 30
/**
 * What may wake the master before its interval (GWT gate 6f): an event this
 * salient, a real surprise (0.8 is about 2.4σ on the calibrated scale) or news
 * that says so (a facet's handoff publishes 0.9). A buffer charged by the mind's
 * own murmur, each a little above the threshold, waits for the interval.
 */
export const EARLY_IGNITION_SALIENCE = 0.8

export const DEFAULT_EXECUTIVE_INTERVAL = 15
export const DEFAULT_COOLDOWN_TICKS = 5

// ── Runtime config reader ────────────────────────────────────

export interface ExecutiveRuntimeConfig {
  executiveInterval: number
  cooldownTicks: number
}

/**
 * The executive's pace this tick: its effective params (base ⊕ prior ⊕ the felt
 * budget, F5), else the constructor's, else the defaults. Read each tick, so a
 * band that stretches the interval reaches the gate, `isFresh` and the stall
 * warning alike.
 */
export function readRuntimeConfig(
  state: ReadonlySimulationState,
  base: ExecutiveEngineConfig
): ExecutiveRuntimeConfig {
  const p = readEffectiveParams( state, 'engine-config-executive')

  return {
    executiveInterval: p.executiveInterval ?? base.executiveInterval ?? DEFAULT_EXECUTIVE_INTERVAL,
    cooldownTicks: p.cooldownTicks ?? base.cooldownTicks ?? DEFAULT_COOLDOWN_TICKS
  }
}