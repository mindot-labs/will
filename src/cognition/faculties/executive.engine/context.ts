// ─────────────────────────────────────────────────────────────
// src/cognition/faculties/executive.engine/context.ts
// ─────────────────────────────────────────────────────────────

import { recentActionRecords } from '#faculties/executive.engine/action.record'
import { AFFECT_STATE_ID } from '#faculties/affective.blender'
import type { ReadonlySimulationState } from '#core/types'
import type { GoalManager } from '#faculties/goal.manager'
import type { WorkingMemory } from '#faculties/working.memory'
import type { ExecutiveContext } from '#faculties/executive.engine/types'
import type { EpisodicConsolidator, EpisodicMemory } from '#faculties/episodic.consolidator'
import type { SemanticIntegrator } from '#faculties/semantic.engine/integrator'
import { readEffectiveParams, summarizePersonaPrior } from '#cognition/persona.prior'
import { readIdentityName } from '#cognition/identity.entity'
import { readSpokenTurns } from '#agency/conversation.aim'
import { callsOf, canonicalOf, CONCEPT_TYPE, kindsOf, mindsOf, namesOf, readAliases, readHandles, readVouched, resolverOf, resolveSubjects, toldKinds, type Resolver } from '#cognition/social.identity'
import { aboutOf, sayAbout, type SignalReferent } from '#senses/about'
import { leaning, placeHeld } from '#cognition/my.place'
import { SCHEMA_ENTITY_TYPE } from '#agency/schemas/repertoire'
import { bindsReferent } from '#agency/types'
import { viewBeliefs } from '#faculties/executive.engine/beliefs.view'
import { compactText, queryMatch, type BroughtBack, type RecallRequest, type RecallSection } from '#faculties/executive.engine/view'

/** How many of the mind's own recent utterances it is shown. Enough to notice a
 *  repetition, few enough not to crowd out what is happening now. */
const SPOKEN_TURNS_SHOWN = 6

/**
 * How many of each a call shows — attention, not the window (LOSSLESS_P5 D5).
 * The rest is counted and reachable by `[RECALL]`, a page of this size at a time.
 */
export const KNOWN_SHOWN    = 6
export const PERCEPTS_SHOWN = 10
export const MEMORIES_SHOWN = 8
export const SECTION_PAGE_SIZE = { beliefs: 30, known: KNOWN_SHOWN, kinds: 12, percepts: PERCEPTS_SHOWN, memories: MEMORIES_SHOWN,
  'self-observations': 6, said: SPOKEN_TURNS_SHOWN, traits: 6 } as const

export interface ContextDependencies {
  workingMemory: WorkingMemory | null
  goalManager: GoalManager | null
  episodicConsolidator: EpisodicConsolidator | null
  semanticIntegrator: SemanticIntegrator | null
}

export async function buildExecutiveContext(
  state: ReadonlySimulationState,
  deps: ContextDependencies,
  /**
   * Optional override for the episodic-recall query. When a focus supplies it
   * (e.g. a conversation facet passes the current message), it drives the single
   * "## Relevant Memories" section instead of the general state+goals query —
   * so conversation recall is message-relevant AND there is exactly one recall
   * surface (no separate per-focus recall block).
   */
  recallQuery?: string,
  /**
   * Who this call is with, by any reference to them: the person a facet is talking
   * to, everyone the executive has a conversation open with. They are always among
   * the people shown, and more of what is known about them is.
   */
  attending: readonly string[] = [],
): Promise<ExecutiveContext> {
  // Identity — read directly from the identity-self entity.
  const identityEntity  = state.entities.get('identity-self')
  // name is the canonical persona name from WillConfig.name (e.g. "Aria", "Guard-1").
  // '' when unknown — NEVER a default. This read used to end in `?? 'Will'`, which
  // is how the container's name reached a tenant's own prompt. See
  // cognition/identity.entity for what that cost.
  const identityName   = readIdentityName( state )
  const identityPrompt = (identityEntity?.metadata?.prompt as string)                    ?? 'I am a self-aware mind.'
  const identityValues = (identityEntity?.metadata?.values as string[])                  ?? []
  const identityTraits = (identityEntity?.metadata?.traits as Record<string, number>)    ?? {}
  // Per-trait baseline + recency (graded salience B/C) — present once the self-model has evaluated.
  const identityTraitStats = identityEntity?.metadata?.traitStats as
    Record<string, { mean: number; shiftDir: number; shiftTick: number }> | undefined
  const identityStyle  = (identityEntity?.metadata?.style  as string)                    ?? 'natural and authentic'

  // Working memory — getItems() returns WMItem[] sorted by activation descending.
  // Filter types that are already rendered elsewhere in the prompt:
  //   conversation.exchange → shown in What Became Of What I Did
  //   goal                  → shown in Active Goals
  const WM_FILTER_TYPES = new Set([ 'conversation.exchange', 'goal' ])
  const who     = resolverOf( state.entities )
  // Current best name for anyone and anything, read once for all that say one.
  const names   = namesOf( state.entities )
  const wmItems = ( deps.workingMemory?.getItems() ?? [] )
    .filter( item => !WM_FILTER_TYPES.has( item.type ) )
  const workingMemory = wmItems.map( item => ({
    type: item.type,
    summary: extractSummary( item.content ),
    activation: item.activation,
    // Storing the evidence in memory and then rendering only the label would
    // lose it just as completely, one step later. A percept entity is swept
    // after 2 ticks and the executive fires on its own schedule, so memory is
    // often where the mind meets an observation at all.
    ...( itemData( item.content ) !== undefined ? { data: itemData( item.content ), ...itemHandle( item.content ) } : {} ),
    ...aboutIn( item.content, who, names ),
  }))

  // Episodic memory — semantic query for relevant memories based on current goals
  // and affective state. Falls back to recent query if semantic not available.
  let memories: ExecutiveContext['memories'] = []
  // Plan ids surfaced by THIS recall (descriptors carry planId) — feeds the
  // relevance filter on the Active Plans awareness section (recall-scoped awareness).
  let relevantPlanIds: string[] = []
  let memoryQuery: string | undefined

  if( deps.episodicConsolidator ){
    // Focus-supplied query (e.g. the live conversation message) takes precedence;
    // otherwise build a general query from current state + goals.
    const semanticQuery = recallQuery && recallQuery.trim().length > 0
      ? recallQuery
      : buildSemanticQuery( state, deps.goalManager )
    memoryQuery = semanticQuery
    
    try {
      // Try semantic search first (if vector memory configured).
      // Omit minSimilarity → defers to the adapter's configured default (0.35,
      // tuned for real sentence embeddings). Hardcoding 0.65 here starved recall.
      // affectiveBias adds gentle mood-congruent recall: memories encoded in a
      // mood like the current one surface a little more readily (weight 0.15 so
      // similarity still dominates).
      const moodValence = state.metrics.get('affect.valence') ?? 0
      const store = deps.episodicConsolidator
      // All of it as the answer lands, marking included: a second recall landing
      // between this read and its marks would make the two depend on how far
      // apart they came, which no record carries (see `_recall`).
      const recalled = await store.semanticQuery(
        semanticQuery,
        { limit: 10, affectiveBias: { valence: moodValence, weight: 0.15 } },
        found => {
          // Augment with recent memories for freshness, each episode once
          const seen     = new Set<string>()
          const combined = [ ...found, ...store.query({ limit: 5 }) ].filter( ep => !seen.has( ep.id ) && seen.add( ep.id ) )

          // Filter goal-type episodes — they duplicate the Active Goals section
          const shown = combined.filter( ep => ep.sourceType !== 'goal').slice( 0, MEMORIES_SHOWN )
          // Recall reinforces retention: marking each surfaced episode as retrieved
          // increments its retrievalCount, which unlocks the ForgettingCurve's
          // retrievalBoost so actively-recalled memories decay slower than unused ones.
          for( const ep of shown ) store.markRetrieved( ep.id, state.tick )
          return shown
        }
      )
      relevantPlanIds = collectPlanIds( recalled )
      memories = recalled.map( ep => ( { ...mapEpisodeToMemory( ep ), ...aboutIn( ep.content, who, names ) } ) )
    }
    catch( err ){
      // Fallback to recent query if semantic fails (no vector memory configured).
      // Sort by createdAt descending so the most recent memories surface first —
      // the default query order may not be chronological when using PMA replay.
      const fallbackResults = deps.episodicConsolidator.query({ limit: 20 })
      const recalled = fallbackResults
        .filter( ep => ep.sourceType !== 'goal')
        .slice()
        .sort( ( a, b ) => ( ( b.createdAt as unknown as number ) ?? 0 ) - ( ( a.createdAt as unknown as number ) ?? 0 ) )
        .slice( 0, MEMORIES_SHOWN )
      relevantPlanIds = collectPlanIds( recalled )
      memories = recalled.map( ep => ( { ...mapEpisodeToMemory( ep ), ...aboutIn( ep.content, who, names ) } ) )
      for( const ep of recalled ) deps.episodicConsolidator?.markRetrieved( ep.id, state.tick )
    }
  }

  // Goals — built before beliefs so their tags can inform belief relevance scoring.
  const goalsList = deps.goalManager?.getActiveGoals() ?? []
  const goals = goalsList.map( g => ({
    id: g.id,
    description: g.description,
    priority: g.priority,
    progress: g.progress,
    status: g.status,
    deadline:              g.deadline as number | undefined,
    lastActionAttemptTick: g.lastActionAttemptTick,
    lastActionType:        g.lastActionType,
  }))

  // What it is here, and what is its own to look after.
  const place = placeHeld( state.entities )

  // Who and what it knows, those this call is with first, and what is known about each
  // on their own line; every other belief under its own heading, naming its subject.
  const withMe = new Set( resolveSubjects( attending, who ) )
  const ranked = rankKnownEntities( state )
  const inOrder = [ ...ranked.filter( p => withMe.has( p.keid ) ), ...ranked.filter( p => !withMe.has( p.keid ) ) ]
  const knownInView = Math.max( KNOWN_SHOWN, inOrder.filter( p => withMe.has( p.keid ) ).length )
  const { beliefs, beyond: beliefsBeyond, known, kinds } = viewBeliefs( {
    // What I answer for is said once, where my place is.
    held:    ( deps.semanticIntegrator?.getBeliefs() ?? [] ).filter( b => !place?.found.some( f => f.id === b.id ) ),
    known:   inOrder,
    kinds:   kindsHeld( state ),
    inView:  knownInView,
    withMe,
    tick:    state.tick as unknown as number,
    goals:   goalsList,
    resolve: who,
  } )

  // Percepts — extract from state entities, sort by salience, take top 10.
  const perceptsRanked = rankPercepts( state, who, names )
  const percepts = perceptsRanked.slice( 0, PERCEPTS_SHOWN )

  // Affect — read from state entities and computed metrics.
  // dominantEmotion and blends are strings/arrays stored on affect-related entities,
  // not in the numeric metrics map.
  const affect = extractAffect( state )

  // Behavioral disposition — PMA seeds risk/exploration/impulsivity onto
  // engine-config-executive at session start, and the persona-prior mirror then
  // *develops* it (base ⊕ prior): exploration grows with openness/creativity,
  // impulsivity falls as conscientiousness is demonstrated. So it is no longer static
  // per session. `readEffectiveParams` only layers a prior onto a key the base already
  // has, so absent a PMA seed this degrades to base ⇒ undefined disposition.
  const execParams = readEffectiveParams( state, 'engine-config-executive')
  const behavioralDisposition = (
    execParams.riskTolerance   !== undefined ||
    execParams.explorationRate !== undefined ||
    execParams.impulsivity     !== undefined
  ) ? {
    riskTolerance:   execParams.riskTolerance   ?? 0.5,
    explorationRate: execParams.explorationRate ?? 0.3,
    impulsivity:     execParams.impulsivity     ?? 0.3,
  } : undefined

  // What became of what I did — this is what closes the Act → Confirm → Perceive
  // loop the prompt's `## What Became Of What I Did` section was written for.
  //
  // It used to scan `decision.record` for an `actionStatus`, a field READ here
  // and written nowhere in the engine. The section therefore rendered zero times
  // across every prompt a live COO ever received, while `## What I've Said
  // Lately` rendered in all of them — the mind could see what it had said and
  // never what it had done. See `action.record.ts` for what that cost.
  // Each act names whom it was toward, by the name I learned (never an id): a
  // withheld outreach that named no one read as nothing, beside a facet's own
  // "I'm sending the report", and the report was written off as delivered.
  const recentActionsCapped = recentActionRecords( state.entities as never ).map( r => {
    const toward = r.targetEntityId ? names.get( who( r.targetEntityId ) ?? r.targetEntityId ) : undefined
    return {
      type: r.type, status: r.status, tick: r.tick, outcome: r.outcome,
      ...( r.planId ? { planId: r.planId } : {} ),
      ...( toward ? { toward } : {} ),
    }
  } )

  // What the mind has said to people lately, and who answered. Newest first,
  // capped — this is a reminder, not a transcript; the conversation itself lives
  // in memory and in "## In Conversation Now".
  const spokenRanked: ExecutiveContext['spokenTurns'] = readSpokenTurns( state.entities )
    .filter( t => !t.isAck )
    .reverse()
    .map( t => ({
      // Roster first, the record's stored name second. A name is learned over
      // time, so records written before the mind knew it keep the raw id — and
      // the same person rendered as both `FKEM` and `discord:15255…` in one list,
      // which reads as two people. The roster holds the current best name.
      target:   names.get( t.targetEntityId ) ?? t.targetEntityName ?? t.targetEntityId,
      text:     t.text,
      age:      Math.max( 0, state.tick - t.tick ),
      answered: t.answeredAt !== undefined,
      ...( t.answeredWith ? { answeredWith: t.answeredWith } : {} ),
    }) )
  const spokenTurns = spokenRanked.slice( 0, SPOKEN_TURNS_SHOWN )

  // How many memories recall could reach (goal episodes are shown as goals).
  const memoriesHeld = deps.episodicConsolidator?.getAllEpisodes().filter( ep => ep.sourceType !== 'goal').length

  // Active/known plans — read persisted `plan` entities so the executive has
  // execution awareness: which plans exist per goal, their status + step
  // progress, enabling it to target a specific plan by id when managing several. (P4)
  const plans: ExecutiveContext['plans'] = []
  for( const entity of state.entities.values() ){
    if( entity.type !== 'plan') continue
    const m = entity.metadata ?? {}
    const steps = ( m['steps'] as Array<{ status?: string }> | undefined ) ?? []
    plans.push({
      id:              entity.id,
      goalId:          ( m['goalId'] as string ) ?? '',
      status:          ( m['status'] as string ) ?? 'unknown',
      executionTier:   ( m['executionTier'] as string ) ?? 'automatic',
      totalSteps:      steps.length,
      completedSteps:  steps.filter( s => s.status === 'completed' || s.status === 'skipped').length,
      expectedOutcome: ( m['expectedOutcome'] as string ) ?? '',
      requestingEntityId: m['requestingEntityId'] as string | undefined,
    })
  }

  // How the Will has self-tuned its own faculties (metacognition persona-prior).
  const selfTuningList = summarizePersonaPrior( state ).map( a => a.description )
  const selfTuning = selfTuningList.length > 0 ? selfTuningList : undefined

  return {
    identity: {
      name:   identityName,
      prompt: identityPrompt,
      values: identityValues,
      traits: identityTraits,
      traitStats: identityTraitStats,
      style:  identityStyle
    },
    worldState: {
      energyLevel: state.metrics.get('energy.level') ?? 100,
      sleepPressure: state.metrics.get('sleep.pressure') ?? 0,
      stressLoad: state.metrics.get('stress.load') ?? 0,
      circadianPhase: state.metrics.get('circadian.phase') ?? 0,
      // `circadian.time_of_day`, not `time.of_day`. The oscillator has always
      // written the first and this has always read the second, so the fallback
      // fired on EVERY tick a Will has ever run: the prompt said `Time: 12.0h`
      // — noon, permanently — beside a phase label that disagreed with it.
      timeOfDay: state.metrics.get('circadian.time_of_day') ?? 12,
      // Tonic threat representation — survives event habituation (guardrail).
      threatLevel: state.metrics.get('threat.level') ?? 0
    },
    affect,
    ...( place ? { place } : {} ),
    goals,
    plans,
    relevantPlanIds,
    percepts,
    abilities: extractAbilities( state ),
    workingMemory,
    memories,
    ...( memoriesHeld !== undefined ? { memoriesHeld } : {} ),
    ...( memoryQuery !== undefined ? { memoryQuery } : {} ),
    beliefs,
    beliefsOmitted: beliefsBeyond.length,
    recentActions: recentActionsCapped,
    spokenTurns,
    behavioralDisposition,
    selfTuning,
    knownEntities: known.length > 0 ? known.slice( 0, knownInView ) : undefined,
    ...( kinds.inView.length > 0 ? { kinds: kinds.inView } : {} ),
    outOfView: {
      beliefs:     beliefsBeyond,
      known:       known.slice( knownInView ),
      kinds:       kinds.beyond,
      percepts:    perceptsRanked.slice( PERCEPTS_SHOWN ),
      spokenTurns: spokenRanked.slice( SPOKEN_TURNS_SHOWN ),
    },
    actionReports: extractActionReports( state ),
    currentFocus: extractCurrentFocus( state, goals )
  }
}

/**
 * Why something I reached for came to nothing, in my own words.
 *
 * These were written for the mind to find out — "silence here is what let a Will
 * spend eleven consecutive actions on an invented `query`" — and reached it only as
 * world percepts. The sense boundary (#118) rightly stopped the mind perceiving its
 * own records, and nothing read them after: every report since went unread.
 */
const ACTION_REPORT_TYPES = new Set([ 'action.unresolved', 'action.unaddressed', 'action.untargeted' ])
export function extractActionReports( state: ReadonlySimulationState ): string[] | undefined {
  const out: string[] = []
  for( const e of state.entities.values() )
    if( ACTION_REPORT_TYPES.has( e.type ) && typeof e.metadata?.['summary'] === 'string')
      out.push( e.metadata['summary'] as string )
  return out.length > 0 ? out.sort() : undefined
}

/**
 * Every host ability the Will holds, whole, and who the field offers each toward
 * right now. The innate stances are already in the preamble, so only host
 * effectors surface here.
 *
 * It read the field alone and kept the first 8 by iteration order. The field is
 * attention-capped and an ability bound to someone enters it only when its target
 * wins a place, so what the mind could see it could do changed tick to tick — a
 * COO escalated an unban, then said she did not have the unban action. What it
 * holds is what it can will (`buildIdeomotorIntents`); the field only says what is
 * on offer, and toward whom, this moment.
 */
export function extractAbilities( state: ReadonlySimulationState ): ExecutiveContext['abilities'] {
  const held = new Map<string, NonNullable<ExecutiveContext['abilities']>[number] & { offered: boolean }>()
  const entry = ( name: string, description?: string ) => {
    let a = held.get( name )
    if( !a ){ a = { name, offered: false }; held.set( name, a ) }
    if( description && !a.description ) a.description = description
    return a
  }

  for( const e of state.entities.values() ){
    const m = e.metadata as Record<string, unknown> | undefined
    if( e.type === SCHEMA_ENTITY_TYPE && m?.['source'] === 'external' && typeof m['id'] === 'string'){
      const a = entry( m['id'] as string, typeof m['description'] === 'string' ? m['description'] as string : undefined )
      if( bindsReferent( m['binds'] ) ){
        a.towardReferent = true
        if( Array.isArray( m['of'] ) && m['of'].length > 0 ) a.of = m['of'] as string[]
      }
    }
  }

  const calls = callsOf( state.entities )
  for( const e of state.entities.values() ){
    if( e.type !== 'affordance') continue
    const m = e.metadata as Record<string, unknown> | undefined
    if( m?.['source'] !== 'external') continue
    const name = typeof m['schema'] === 'string' ? m['schema'] as string : undefined
    if( !name ) continue
    const a = entry( name, typeof m['description'] === 'string' ? m['description'] as string : undefined )
    // Lacking only its specifics is not unavailable: she supplies them by willing it.
    const lacking = Array.isArray( m['lacking'] ) && m['lacking'].length > 0
    if( m['available'] === false && !lacking ){ if( !a.offered ) a.unavailable = true; continue }
    a.offered = true
    delete a.unavailable
    const params = m['parameters'] as Record<string, unknown> | undefined
    const target = m['targetEntityId']
      ? calls.get( m['targetEntityId'] as string ) ?? ( typeof params?.['targetEntityName'] === 'string' ? params['targetEntityName'] as string : String( m['targetEntityId'] ) )
      : undefined
    if( target && !( a.targets ??= [] ).includes( target ) ) a.targets.push( target )
  }

  const out = [ ...held.values() ]
    .sort( ( x, y ) => x.name < y.name ? -1 : x.name > y.name ? 1 : 0 )
    .map( ( { offered: _o, ...a } ) => a )
  return out.length > 0 ? out : undefined
}

/**
 * What the Will is currently focused on (the `task-switch-focus` entity from task.switcher)
 * plus the effort cost of switching away (the `task_switch.switch_cost` metric = effective
 * baseSwitchCost). Surfaces task-persistence into the executive's reasoning — previously
 * task.switcher computed this but it reached nothing. Undefined when nothing is in focus.
 */
export function extractCurrentFocus(
  state: ReadonlySimulationState,
  goals: ExecutiveContext['goals']
): ExecutiveContext['currentFocus'] {
  const m = state.entities.get('task-switch-focus')?.metadata as Record<string, unknown> | undefined
  if( !m?.goalId ) return undefined
  return {
    goalId:          m.goalId as string,
    goalDescription: goals.find( g => g.id === m.goalId )?.description,
    focusTicks:      ( m.focusTicks as number ) ?? 0,
    switchCost:      state.metrics.get('task_switch.switch_cost') ?? 0,
  }
}

/**
 * The kinds of thing it knows, by name: those it found, and those it was told of. One that
 * is both is one kind, with what was said of it kept apart from what was found.
 */
function kindsHeld( state: ReadonlySimulationState ): NonNullable<ExecutiveContext['kinds']> {
  const kinds = new Map<string, NonNullable<ExecutiveContext['kinds']>[number]>()
  for( const e of state.entities.values() )
    if( e.type === CONCEPT_TYPE ){
      const { name, minds } = ( e.metadata ?? {} ) as { name?: string; minds?: boolean }
      if( name ) kinds.set( e.id, { keid: e.id, name, ...( minds === undefined ? {} : { minds } ) } )
    }

  for( const [ keid, { name, description, minds, relations } ] of toldKinds( state.entities ) ){
    const found = kinds.get( keid )
    const told  = { ...( description ? { description } : {} ), ...( relations?.length ? { relations } : {} ),
                    ...( minds !== undefined && found?.minds !== undefined && found.minds !== minds ? { minds } : {} ) }
    kinds.set( keid, { keid, name, ...( minds === undefined ? {} : { minds } ), ...found, ...( Object.keys( told ).length > 0 ? { told } : {} ) } )
  }
  return [ ...kinds.values() ].sort( ( a, b ) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0 )
}

/**
 * Everyone and everything the Will knows: the dossier, joined by keid with the faculties
 * that model other minds — theory-of-mind (`tom-*`: what they want/feel), reputation
 * (`reputation-*`: trust/cooperativeness) and attachment (`bond-*`: closeness). Sorted by
 * recency, so the executive can reason about *whom and what it is dealing with* without
 * flooding the prompt. What only passed, and it has nothing of its own about, comes after
 * all the rest: six deliveries in a minute would leave nobody in view.
 */
export function rankKnownEntities( state: ReadonlySimulationState ): NonNullable<ExecutiveContext['knownEntities']> {
  type Acc = NonNullable<ExecutiveContext['knownEntities']>[number] & { _recency: number; _unremarked?: boolean }
  const byKeid = new Map<string, Acc>()

  // Recognition (Phase 5): redirect a fused alias keid to its canonical referent, so the
  // triple / dossier / beliefs under the old keid all aggregate under the one someone.
  const alias = readAliases( state.entities )
  const kinds = new Map( kindsHeld( state ).map( k => [ k.keid, k.name ] ) )
  const named = namesOf( state.entities )
  const get = ( id: string ): Acc => {
    id = canonicalOf( alias, id )
    let a = byKeid.get( id )
    // What only the faculties that model minds know of is someone; a dossier, when there
    // is one, says for itself. name stays undefined until the Will actually learns it.
    if( !a ){ a = { keid: id, minds: true, _recency: 0 }; byKeid.set( id, a ) }
    return a
  }

  for( const e of state.entities.values() ){
    const m = ( e.metadata ?? {} ) as Record<string, unknown>
    if( e.type === 'theory_of_mind' && m.keid ){
      const a = get( m.keid as string )
      a.intention  = ( m.dominantIntention as string | null ) ?? undefined
      a.emotion    = ( m.estimatedEmotion as string | null ) ?? undefined
      a.confidence = m.modelConfidence as number
    }
    else if( e.type === 'reputation' && m.keid ){
      const a = get( m.keid as string )
      if( typeof m.name === 'string') a.name = m.name
      a.trust           = m.trustworthiness as number
      a.cooperativeness = m.cooperativeness as number
      a.reliability   ??= m.reliability as number   // the social one — the dossier's wins if present
      a._recency        = Math.max( a._recency, ( m.lastInteractionTick as number ) ?? 0 )
    }
    else if( e.type === 'known-entity' && m.keid ){
      // The perceptual dossier (known.entity.tracker): a learned name, what it is, recency,
      // and the *general* track-record reliability (decision #3 — authoritative over the
      // social one). (familiarity is intentionally NOT surfaced — it decays each
      // tick and would churn the cached prompt; it stays internal to the tracker.)
      const a = get( m.keid as string )
      if( typeof m.name === 'string') a.name = m.name
      const minds = mindsOf( m )
      if( minds === undefined ) delete a.minds
      else a.minds = minds
      if( Array.isArray( m.is ) )
        a.is = ( m.is as Array<{ concept: string; confidence: number }> ).flatMap( k => {
          const name = kinds.get( k.concept )
          return name ? [ { ...k, name } ] : []
        } )
      const vouched = readVouched( m )
      if( vouched.length > 0 ){
        a.ids = vouched.map( v => v.id )
        const told = kindsOf( { vouched }, alias ).flatMap( concept => {
          const name = kinds.get( concept )
          return name && !a.is?.some( k => k.concept === concept ) ? [ { concept, name } ] : []
        } )
        if( told.length > 0 ) a.told = told
      }
      if( m.unremarked === true ) a._unremarked = true
      if( typeof m.reliability === 'number') a.reliability = m.reliability as number

      // The routes, so choosing where to say something is a decision the mind
      // makes rather than a fallback the plumbing makes for it.
      const handles = readHandles( m )
      if( handles.length > 0 )
        a.handles = handles.map( h => {
          const place = h.place && named.get( canonicalOf( alias, h.place ) )
          return {
            keid: h.keid,
            ...( h.private === undefined ? {} : { private: h.private } ),
            ...( place ? { place } : {} ),
            ...( h.lastSeenTick === undefined ? {} : { metAgo: Math.max( 0, state.tick - h.lastSeenTick ) } ),
          }
        } )

      // An identity the mind has not settled. Carried as NAMES where it knows
      // them, because a raw keid in a prompt is noise it cannot act on.
      if( Array.isArray( m.suspectedSameAs ) )
        a.mayBeSameAs = ( m.suspectedSameAs as string[] )
          .map( k => named.get( k ) )
          .filter( ( n ): n is string => !!n )
      a._recency = Math.max( a._recency, ( m.lastSeenTick as number ) ?? 0 )
    }
    else if( e.type === 'attachment.bond'){
      const keid = ( m.keid as string ) ?? e.id.replace( /^bond-/, '')
      get( keid ).closeness = m.strength as number
    }
  }

  return [ ...byKeid.values() ]
    .sort( ( a, b ) => Number( !!a._unremarked ) - Number( !!b._unremarked ) || b._recency - a._recency || ( b.closeness ?? 0 ) - ( a.closeness ?? 0 ) )
    .map( ( { _recency, _unremarked, ...rest } ) => rest )
}

/** Who and what I know as the view shows them: the most recent few, or undefined when none. */
export function extractKnownEntities( state: ReadonlySimulationState ): ExecutiveContext['knownEntities'] {
  const known = rankKnownEntities( state )
  return known.length > 0 ? known.slice( 0, KNOWN_SHOWN ) : undefined
}

/**
 * Build a semantic query string from current cognitive state.
 * Combines active goals, current affect, and recent percepts.
 */
function buildSemanticQuery(
  state: ReadonlySimulationState,
  goalManager: GoalManager | null
): string {
  const parts: string[] = []

  // Active goals (highest priority first)
  const goals = goalManager?.getActiveGoals().slice( 0, 3 ) ?? []
  if( goals.length > 0 ){
    parts.push(`Current goals: ${goals.map( g => g.description ).join('; ')}`)
  }

  // Dominant emotion if intense
  const valence = state.metrics.get('affect.valence') ?? 0
  const dominantEmotion = valence > 0.3 ? 'positive' : valence < -0.3 ? 'negative' : 'neutral'
  if( dominantEmotion !== 'neutral') parts.push(`Feeling ${dominantEmotion}`)

  // A "Talking with: …" hint used to be built here from `communication` entities.
  // Nothing has ever written that type (#114), so the clause never fired. Removed
  // rather than repointed: the inbound entity that now exists (`conversation.received`)
  // is consumed within one tick, so it is not a dependable source for a recall hint —
  // restoring this wants a durable interlocutor signal, which is its own decision.

  // Recent percepts (top 3 by salience)
  const percepts = extractPercepts( state ).slice( 0, 3 )
  if( percepts.length > 0 ){
    parts.push(`Recently observed: ${percepts.map( p => p.about ? `${ p.summary } (about ${ sayAbout( p.about ) })` : p.summary ).join('; ')}`)
  }

  return parts.length > 0 ? parts.join('. ') : 'Current situation'
}

/** Pull planIds from recalled plan-descriptor episodes (their content carries planId). */
function collectPlanIds( episodes: Array<{ content: unknown }> ): string[] {
  const ids: string[] = []
  for( const ep of episodes ){
    const c = ep.content as Record<string, any> | null | undefined
    const pid = c?.[ 'planId' ] ?? c?.[ 'content' ]?.[ 'planId' ]
    if( typeof pid === 'string') ids.push( pid )
  }
  return [ ...new Set( ids ) ]
}

function _extractEpisodeContent( raw: unknown ): string {
  if( typeof raw === 'string') return raw
  if( typeof raw !== 'object' || raw === null ) return String( raw )
  const c = raw as Record<string, unknown>

  // WMItem wrapper: { wmType, content: { description | summary | ... } }
  // Check wmType first so we correctly unwrap structured WM items.
  if( typeof c['wmType'] === 'string'){
    const inner = c['content']
    if( typeof inner === 'string') return inner
    if( typeof inner === 'object' && inner !== null ){
      const ic = inner as Record<string, unknown>
      if( typeof ic['description'] === 'string') return ic['description']
      if( typeof ic['summary']     === 'string') return ic['summary']
      if( typeof ic['userMessage'] === 'string'){
        const reply = typeof ic['willReply'] === 'string' ? ` → "${ic['willReply']}"` : ''
        return `"${ic['userMessage']}"${reply}`
      }
    }
  }

  // Plain percept WMItem: { summary }  or nested { content: { summary } }
  if( typeof c['summary'] === 'string') return c['summary']
  const inner = c['content']
  if( typeof inner === 'string') return inner
  if( typeof inner === 'object' && inner !== null ){
    const ic = inner as Record<string, unknown>
    if( typeof ic['summary'] === 'string') return ic['summary']
    if( typeof ic['description'] === 'string') return ic['description']
  }
  // Belief: { statement }
  if( typeof c['statement'] === 'string') return c['statement']
  // Conversation turn: { userMessage, willReply }
  if( typeof c['userMessage'] === 'string'){
    const reply = typeof c['willReply'] === 'string' ? ` → "${c['willReply']}"` : ''
    return `"${c['userMessage']}"${reply}`
  }
  // Goal: { description }
  if( typeof c['description'] === 'string') return c['description']
  // A shape none of the above knows: itself, whole (it was cut at 200).
  return compactText( raw )
}

export function mapEpisodeToMemory( ep: {
  id?: string
  matchedPage?: number
  content: unknown
  emotionalTags?: Record<string, number>
  activationStrength: number
  timestamp?: unknown
} ): {
  content: string
  relevance: number
  emotionalContext: string
  tick?: number
  id?: string
  matchedPage?: number
} {
  const dominantEmotion = Object.entries( ep.emotionalTags ?? {} )
                                .sort( ( [, a], [, b] ) => b - a )[0]?.[0] ?? 'neutral'

  // An observation remembered: its WM content (`content.content`) holds the data
  // and the percept id. It was recalled as its label alone, so once it left
  // working memory the mind knew it had read something and not what it said.
  const held = ( ep.content as { content?: unknown } | null )?.content
  const data = itemData( held )
  return {
    content:          _extractEpisodeContent( ep.content ),
    relevance:        ep.activationStrength,
    emotionalContext: dominantEmotion,
    tick:             typeof ep.timestamp === 'number' ? ep.timestamp : undefined,
    ...( ep.id ? { id: ep.id } : {} ),
    ...( data !== undefined ? { data, ...itemHandle( held ), ...( ep.matchedPage ? { matchedPage: ep.matchedPage } : {} ) } : {} ),
  }
}

/**
 * What a held thing was about, with the mind's own name for what its host gave none.
 * Filled in as it is read: a name learned since is the one to know it by.
 */
function aboutIn( held: unknown, who: Resolver, names: ReadonlyMap<string, string> ): { about?: SignalReferent[] } {
  const about = aboutOf( held )
  return about ? { about: about.map( a => {
    const name = a.name ?? names.get( who( a.id ) ?? '')
    return name ? { ...a, name } : a
  } ) } : {}
}

/** The handle of the percept a held item came from — `content.entityId`. */
function itemHandle( content: unknown ): { handle?: string } {
  const id = content && typeof content === 'object' ? ( content as Record<string, unknown> )['entityId'] : undefined
  return typeof id === 'string' ? { handle: id } : {}
}

/** A working-memory item's host payload, when it carries one. */
function itemData( content: unknown ): unknown {
  if( content && typeof content === 'object')
    return ( content as Record<string, unknown> )['data']
  return undefined
}

/** A held item's label, whole — it was cut at 120 (LOSSLESS P5b). */
function extractSummary( content: unknown ): string {
  if( typeof content === 'string')
    return content

  if( content && typeof content === 'object'){
    const obj = content as Record<string, unknown>

    return (obj.summary as string)
            ?? (obj.description as string)
            ?? compactText( { ...obj, data: undefined } )   // its data renders beneath
  }

  return String( content ?? '')
}

function extractPercepts( state: ReadonlySimulationState ): ExecutiveContext['percepts'] {
  return rankPercepts( state, resolverOf( state.entities ), namesOf( state.entities ) ).slice( 0, PERCEPTS_SHOWN )
}

/** Every percept in state, what weighs most to me first, each with the salience it was sent with. */
function rankPercepts( state: ReadonlySimulationState, who: Resolver, names: ReadonlyMap<string, string> ): ExecutiveContext['percepts'] {
  const percepts: Array<{ weight: number; view: ExecutiveContext['percepts'][number] }> = []
  const weigh = leaning( state )

  for( const entity of state.entities.values() ){
    if( entity.type !== 'percept' && entity.type !== 'percept.social') continue

    const summary = (entity.metadata?.summary as string)
                    ?? (entity.metadata?.content as string)
                    ?? ''
    if( !summary || summary.startsWith('New percept:') ) continue

    percepts.push({ weight: weigh( entity.metadata ), view: {
      category: (entity.metadata?.category as string) ?? 'general',
      summary,
      // What the host actually sent, beside the label the engine wrote. A mind
      // reasoning only from labels is reasoning from somebody else's summary of
      // the evidence.
      ...( entity.metadata?.data !== undefined ? { data: entity.metadata.data, handle: entity.id } : {} ),
      ...aboutIn( entity.metadata, who, names ),
      salience: (entity.metadata?.salience as number) ?? 0
    } })
  }

  return percepts.sort( ( a, b ) => b.weight - a.weight ).map( p => p.view )
}

/**
 * Extract affective state from the simulation.
 *
 * Valence, arousal, and dominance are numeric metrics stored in state.metrics
 * (Map<string, number>). dominantEmotion and blends are non-numeric — they come
 * from the affective state entity written by AffectiveBlender each tick.
 */
function extractAffect( state: ReadonlySimulationState ): ExecutiveContext['affect'] {
  // Numeric core affect dimensions — these ARE in the metrics map.
  const valence   = state.metrics.get('affect.valence')   ?? 0
  const arousal   = state.metrics.get('affect.arousal')   ?? 0.5
  const dominance = state.metrics.get('affect.dominance') ?? 0.5

  // Non-numeric affect data — read from the entity AffectiveBlender writes each
  // tick. The id comes from the writer rather than being spelled again here: this
  // read used to look for 'affective-state', which nothing has ever written, so
  // both values silently took their fallbacks in every prompt ever rendered.
  let dominantEmotion = 'neutral'
  let blends: string[] = []

  const affectEntity = state.entities.get( AFFECT_STATE_ID )
  if( affectEntity ){
    dominantEmotion = (affectEntity.metadata?.dominantEmotion as string) ?? 'neutral'
    blends = (affectEntity.metadata?.blends as string[]) ?? []
  }

  return { dominantEmotion, valence, arousal, dominance, blends }
}
/**
 * What the mind asked to have brought back, resolved against what it holds — the
 * live percept, else the working-memory item that holds it, else the episode it
 * became. One handle (the percept's id) reaches an item for as long as she
 * remembers it. Reading an episode is a retrieval and strengthens it, as recall
 * already does. Never a percept and never a WM item: remembering consults no
 * world (LOSSLESS_P5, the agency rules).
 */
export function resolveBroughtBack(
  asked: ReadonlyArray<{ doc: string; page: number }>,
  state: ReadonlySimulationState,
  deps:  Pick<ContextDependencies, 'workingMemory' | 'episodicConsolidator'>,
): BroughtBack[]
export function resolveBroughtBack(
  asked: ReadonlyArray<RecallRequest>,
  state: ReadonlySimulationState,
  deps:  Pick<ContextDependencies, 'workingMemory' | 'episodicConsolidator'>,
): Array<BroughtBack | SectionRecall>
export function resolveBroughtBack(
  asked: ReadonlyArray<RecallRequest>,
  state: ReadonlySimulationState,
  deps:  Pick<ContextDependencies, 'workingMemory' | 'episodicConsolidator'>,
): Array<BroughtBack | SectionRecall> {
  return asked.map( r => {
    if( 'section' in r ) return { kind: 'section' as const, section: r.section, page: r.page, ...( r.query ? { query: r.query } : {} ) }
    const { doc: handle, page } = r
    const percept = state.entities.get( handle )
    if( percept?.type === 'percept' && percept.metadata?.['data'] !== undefined ){
      const m = percept.metadata
      return { handle, page, data: m['data'], label: m['summary'] as string | undefined,
        provenance: m['provenance'] as string | undefined, sourceIntentId: m['sourceIntentId'] as string | undefined,
        tick: ( m['tick'] as number | undefined ) ?? percept.updatedAtTick as number | undefined }
    }

    const held = deps.workingMemory?.getItems().find( i => itemHandle( i.content ).handle === handle )
    if( held && itemData( held.content ) !== undefined ){
      const c = held.content as Record<string, unknown>
      return { handle, page, data: c['data'], label: c['summary'] as string | undefined,
        provenance: c['provenance'] as string | undefined, sourceIntentId: c['sourceIntentId'] as string | undefined,
        tick: held.createdAt as unknown as number }
    }

    const episode = deps.episodicConsolidator?.getAllEpisodes().find( ep =>
      ep.id === handle || itemHandle( ( ep.content as { content?: unknown } | null )?.content ).handle === handle )
    const kept = ( episode?.content as { content?: unknown } | null )?.content
    if( episode && itemData( kept ) !== undefined ){
      deps.episodicConsolidator!.markRetrieved( episode.id, state.tick )
      const c = kept as Record<string, unknown>
      return { handle, page, data: c['data'], label: c['summary'] as string | undefined,
        provenance: c['provenance'] as string | undefined, sourceIntentId: c['sourceIntentId'] as string | undefined,
        tick: episode.timestamp as unknown as number }
    }

    return { handle, page }
  } )
}

/**
 * A page or a search of a section she asked for (LOSSLESS P5c). Rendered on the
 * next call from that call's own context, in the section's own lines, so a page
 * is ranked exactly as the view ranks. Memories alone are fetched here: a search
 * of them is a semantic query, and that is async.
 */
export interface SectionRecall {
  kind:     'section'
  section:  RecallSection
  page:     number
  query?:   string
  memories?: { items: ExecutiveContext['memories']; pages: number; found: number }
}

/**
 * Everything she asked to have brought back, resolved: documents by handle, a
 * memories page or search fetched from the episodic store (a retrieval — it
 * strengthens what it reaches, as recall always has), other sections passed on
 * to be rendered from the call's own context.
 */
export async function resolveRecall(
  asked:   ReadonlyArray<RecallRequest>,
  state:   ReadonlySimulationState,
  deps:    Pick<ContextDependencies, 'workingMemory' | 'episodicConsolidator'>,
  context: Pick<ExecutiveContext, 'memories' | 'memoriesHeld' | 'memoryQuery'>,
): Promise<Array<BroughtBack | SectionRecall>> {
  const resolved = resolveBroughtBack( asked, state, deps )
  for( const r of resolved )
    if( 'kind' in r && r.kind === 'section' && r.section === 'memories')
      r.memories = await recallMemories( r, state, deps, context )
  return resolved
}

async function recallMemories(
  r:       SectionRecall,
  state:   ReadonlySimulationState,
  deps:    Pick<ContextDependencies, 'episodicConsolidator'>,
  context: Pick<ExecutiveContext, 'memories' | 'memoriesHeld' | 'memoryQuery'>,
): Promise<NonNullable<SectionRecall['memories']>> {
  const store = deps.episodicConsolidator
  if( !store ) return { items: [], pages: 1, found: 0 }

  const inView = new Set( context.memories.map( m => m.id ).filter( Boolean ) )
  const size   = MEMORIES_SHOWN
  const query  = r.query ?? context.memoryQuery ?? ''

  // The page as the store stands when the answer lands, marked in the same step
  // (see `_recall` in the consolidator).
  const page = ( found: EpisodicMemory[] ) => {
    const held = store.getAllEpisodes().filter( ep => ep.sourceType !== 'goal')

    // Ranked by meaning when the index answers; by the words they share when it
    // cannot (no index, or nothing above its similarity floor); a page with no
    // query and no index, newest first — the view's own fallback order.
    let ranked = found.filter( ep => ep.sourceType !== 'goal')
    if( ranked.length === 0 )
      ranked = r.query
        ? held.map( ( ep, i ) => ( { ep, i, score: queryMatch( r.query!, _extractEpisodeContent( ep.content ) ) } ) )
            .filter( m => m.score > 0 ).sort( ( a, b ) => b.score - a.score || a.i - b.i ).map( m => m.ep )
        : [ ...held ].sort( ( a, b ) => ( b.createdAt as unknown as number ?? 0 ) - ( a.createdAt as unknown as number ?? 0 ) )

    // Asked for someone by name or id: what happened with them, then what only sounds
    // like it. An exchange rarely says who it was with, so its words do not find it.
    if( r.query ){
      const withThem = store.query({ about: [ r.query ], limit: Infinity }).filter( ep => ep.sourceType !== 'goal')
      const first    = new Set( withThem.map( ep => ep.id ) )
      ranked = [ ...withThem, ...ranked.filter( ep => !first.has( ep.id ) ) ]
    }

    // A search's page n is its nth best `size`; a plain page n is the (n−1)th
    // `size` of those not already in view (page 1 is the view itself).
    const from  = r.query ? ranked : r.page === 1 ? ranked.filter( ep => inView.has( ep.id ) ) : ranked.filter( ep => !inView.has( ep.id ) )
    const nth   = r.query || r.page === 1 ? r.page : r.page - 1
    const items = from.slice( ( nth - 1 ) * size, nth * size )
    for( const ep of items ) store.markRetrieved( ep.id, state.tick )
    const pages = r.query ? Math.max( 1, Math.ceil( ranked.length / size ) ) : 1 + Math.ceil( Math.max( 0, held.length - inView.size ) / size )
    return { items: items.map( mapEpisodeToMemory ), pages, found: r.query ? ranked.length : held.length }
  }

  const want = r.query ? r.page * size : ( r.page - 1 ) * size + inView.size
  return query ? store.semanticQuery( query, { limit: want }, page ) : page( [] )
}
