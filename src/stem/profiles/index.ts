// ─────────────────────────────────────────────────────────────
// src/stem/profiles/index.ts — World profile registry
// ─────────────────────────────────────────────────────────────
//
// A world profile is a named kind of world: a description of it, as any host may give
// (ONTOLOGY §4.7), and the effectors a Will is granted there. What a host says of its own
// world (`WillConfig.world`) is merged over it.
//
// Profiles are pure config — no execution logic.
// The host system still executes all effectors via effector_invoked SSE events.
// ─────────────────────────────────────────────────────────────

import type { WorldDescription } from '#cognition/world.description'

export interface WorldProfile extends WorldDescription {
  id:          string
  name:        string
  description: string
  /** Effectors pre-granted when this profile is active. */
  effectors:   string[]
}

const _registry: Record<string, WorldProfile> = {}

/** Register a world profile. Built-in profiles register on module import. */
export function registerProfile( profile: WorldProfile ): void {
  _registry[ profile.id ] = profile
}

/** Resolve a profile by id. Returns undefined if not registered. */
export function resolveProfile( id: string ): WorldProfile | undefined {
  return _registry[ id ]
}

/** List all registered profile ids. */
export function listProfiles(): string[] {
  return Object.keys( _registry )
}

