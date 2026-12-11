// ─────────────────────────────────────────────────────────────
// src/cognition/world.description.ts — how a host says what its world is, and how it is held
// ─────────────────────────────────────────────────────────────
//
// The words of the door (ONTOLOGY §4.7) and the one reader of what came through it.
// Nothing here writes: `declared.world.ts` does, and only that.
// ─────────────────────────────────────────────────────────────

export const DECLARED_WORLD_ID   = 'world-declared'
export const DECLARED_WORLD_TYPE = 'world.declared'

// ── What a host says ──────────────────────────────────────────

/** Something that is the mind's to look after, while it holds the position. */
export interface Duty {
  /** In words: *the north beds*, *whoever comes to the desk at night*. */
  what:   string
  /** The things and the kinds that is, by the host's ids or by their word. Absent: `what` is the word itself. */
  about?: string[]
}

/**
 * What the mind is HERE (ONTOLOGY §4.6). It is neither who the mind is, which is its
 * persona, nor what it is after, which is its goals. It ends when the mind leaves.
 *
 * Never a permission: what a Will may do is decided by its grants and the policy
 * arbiter, and neither reads this.
 */
export interface Position {
  /** *caretaker*, *friend*, *innkeeper*. */
  as:          string
  where?:      string
  answersFor?: Duty[]
  /** Who it answers to, by the host's ids or by name. */
  answersTo?:  string[]
}

/** A kind of thing in the host's world. */
export interface KindDescription {
  name:         string
  description?: string
  /** Whether those of this kind are someone (true) or something (false). */
  minds?:       boolean
  /** How it stands to other kinds: `{ name: 'grows in', to: 'bed' }`. */
  relations?:   Array<{ name: string; to: string; description?: string }>
  /** True: there is no such kind here, or there no longer is. */
  withdrawn?:   boolean
}

/**
 * How a host describes its world, at creation or at any time after. Every field is
 * optional and an empty description is a good one: a mind told nothing learns its
 * world from scratch.
 *
 * What is given is merged over what was: a kind not mentioned is a kind not changed,
 * and so is each of its fields. Withdrawing is said outright, as `null` for the context
 * or the position and as `withdrawn` for a kind.
 */
export interface WorldDescription {
  /** Prose about the place. The mind reads it as `## My Environment`. */
  context?:  string | null
  kinds?:    KindDescription[]
  /** What the mind is there. A mind may hold several, or none, and none is not a fault. */
  position?: Position | Position[] | null
}

// ── What is held of it ────────────────────────────────────────

/** A kind the mind was told of. `id` is the kind's own, the same one a learned kind of that word has. */
export type DeclaredKind = Omit<KindDescription, 'withdrawn'> & { id: string }

export interface DeclaredWorld {
  context?:  string
  kinds:     DeclaredKind[]
  positions: Position[]
}

export const NOTHING_DECLARED: DeclaredWorld = { kinds: [], positions: [] }

/** What the mind was told of its world. Nothing at all, where nobody said. */
export function readDeclared( entities: ReadonlyMap<string, { metadata?: unknown }> ): DeclaredWorld {
  return { ...NOTHING_DECLARED, ...( entities.get( DECLARED_WORLD_ID )?.metadata as Partial<DeclaredWorld> | undefined ) }
}

/** A list of positions, however many were given. */
export const positionsIn = ( said: WorldDescription['position'] ): Position[] =>
  !said ? [] : Array.isArray( said ) ? said : [ said ]
