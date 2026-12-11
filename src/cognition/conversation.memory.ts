// ─────────────────────────────────────────────────────────────
// src/cognition/conversation.memory.ts
// ─────────────────────────────────────────────────────────────
//
// The single authority for the `conversation.exchange` working-memory item.
//
// A completed conversational turn is persisted as a `working_memory.item` state
// entity so it flows through WorkingMemory → EpisodicConsolidator → vector. There
// are two producers and they MUST agree on the shape:
//
//   - AuditionEngine        — reactive replies (someone spoke → the Will answered)
//   - ProactiveCommunicator — proactive outreach (the Will decided to reach out)
//
// Both call `buildConversationExchange`; each applies the result via its own sink
// (AuditionEngine → memory sink / setEntity; ProactiveCommunicator → StateCommands).
// Per-caller knobs (activation, attendedCount, threadId, the id/createdAt stamps)
// stay parameters; the row shape, tags, and summary live here once.
//
// Downstream consumers read the STRUCTURED fields (`userMessage` / `willReply` in
// executive context + semantic clustering), with `summary` as the fallback — so
// both producers now emit the structured fields, not just a summary string.
// ─────────────────────────────────────────────────────────────

import type { SignalReferent } from '#senses/about'

export interface ConversationExchangeInput {
  /** Stable entity id of the other party. */
  entityId:       string
  /** Display name; falls back to entityId. */
  entityName?:    string
  /** The inbound message. Empty string for proactive, master-initiated outreach. */
  userMessage:    string
  /** What the inbound message was about, as its host named each (ONTOLOGY §4.4). */
  about?:         SignalReferent[]
  /** What the Will said. May be empty (formulated-but-unspoken still gets remembered). */
  willReply:      string
  /** Conversation thread, when the producer has one (replies do; outreach may not). */
  threadId?:      string
  /** Sim tick, when the producer is on-tick. Omitted off-tick. */
  tick?:          number
  /** WM activation. Default 0.85; AuditionEngine passes a confidence-derived value. */
  activation?:    number
  /** WM attended count. Default 3. */
  attendedCount?: number
  /**
   * Unique, DETERMINISTIC id seed — the sim tick plus a hash of the words (the
   * `_sentKey` recipe). Never the wall clock: this id outlives the item, because
   * the episode it becomes remembers it as its source (LOSSLESS P0), and a
   * wall-clock id in durable state is a run that cannot replay (R2).
   */
  idSeed:         number | string
  /** Top-level createdAt. Pass on the StateCommands path; omit when setEntity stamps it. */
  createdAt?:     number
}

export interface ConversationExchangeEntity {
  id:         string
  type:       'working_memory.item'
  createdAt?: number
  metadata:   Record<string, unknown>
}

export function buildConversationExchange( input: ConversationExchangeInput ): ConversationExchangeEntity {
  const {
    entityId, userMessage, willReply, threadId, tick,
    activation = 0.85, attendedCount = 3, idSeed, createdAt, about,
  } = input
  const name = input.entityName ?? entityId

  return {
    id:   `wm-exchange-${ entityId }-${ idSeed }`,
    type: 'working_memory.item',
    ...( createdAt !== undefined ? { createdAt } : {} ),
    metadata: {
      wmType:        'conversation.exchange',
      activation,
      attendedCount,
      tags:          [ 'conversation', 'exchange' ],
      // The address they spoke from. It becomes the someone when it becomes a memory
      // (EpisodicConsolidator), which has the state to say who that is. And whatever it
      // was about, by its host's id; `regarding` is how the memory says it.
      about:         [ ...new Set( [ entityId, ...( about ?? [] ).map( a => a.id ) ] ) ],
      ...( about?.length ? { regarding: about } : {} ),
      // Whole. This label is what recall renders for the exchange, so a cut here
      // was a cut of her memory of the conversation, 100 characters a side.
      summary:       userMessage
        ? `${ name }: "${ userMessage }" → "${ willReply }"`
        : `I → ${ name }: "${ willReply }"`,
      entityId,
      entityName:    name,
      userMessage,
      willReply,
      ...( threadId ? { threadId } : {} ),
      ...( tick !== undefined ? { tick } : {} ),
    },
  }
}
