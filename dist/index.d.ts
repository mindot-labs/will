import { a as SimulationContext, b as SeededPRNG, c as SimulationEntity, T as Timestamp, d as SimulationEvent, e as StateManager, f as Tick, g as SimulationState, R as RestoreOptions, h as StateCommands, i as ReasoningFootprint, j as ReadonlySimulationState, C as ConflictReport, k as ConflictStrategy, l as ConflictResolution, O as OutboundEnvelope, A as AckResult, m as ExternalTransport, I as InboundEnvelope, n as TransportStatus, o as ChainVerification, p as ChainHead, q as ChainEntry, r as RecordDigest, s as AnchoringOptions, t as WorldDescription, P as PolicyDecision, u as DenialFinality, v as PolicyArbiter, w as PolicyInvocation, V as Verdict } from './will-CE3RDeGR.js';
export { x as AckEnvelope, y as ActionRequest, z as ActionResult, B as ActionSelector, F as ActivityEnvelope, G as ActivityEvent, H as ActivityEventHandler, J as AestheticEvaluator, K as AestheticEvaluatorConfig, L as AffectiveBlender, M as AffectiveBlenderConfig, N as AffordanceSynthesizer, Q as ApiKey, U as AsyncEngine, X as AsyncEngineConfig, Y as AttachmentEvaluator, Z as AttachmentEvaluatorConfig, _ as AttentionAllocator, $ as AttentionAllocatorConfig, a0 as AuditionEngine, a1 as AutobiographicalNarrator, a2 as AutobiographicalNarratorConfig, a3 as BACKGROUND_DEMAND, a4 as BehavioralProbeResult, a5 as BiasDetector, a6 as BiasDetectorConfig, a7 as BodyKind, a8 as BodySignal, a9 as BudgetBand, aa as BudgetBands, ab as BudgetSignal, ac as BunStorageAdapter, ad as ChunkEnvelope, ae as CircadianConfig, af as CircadianOscillator, ag as ClockConfig, ah as Cognition, ai as CognitiveHealth, aj as ConfidenceCalibrator, ak as ConfidenceCalibratorConfig, al as Coordinates, am as CreateWillOptions, an as DEFAULT_BUDGET_BANDS, ao as DeclaredKind, ap as DeclaredWorld, aq as DefaultEventBus, ar as DefaultMetricCollector, as as DefaultOrchestrator, at as DefaultReplayRecorder, au as DefaultReplaySession, av as DefaultScenario, aw as DefaultSerializer, ax as DefaultSimulation, ay as DefaultSimulationClock, az as DefaultStateManager, aA as DefaultVectorMemoryAdapter, aB as DeliberationEngine, aC as DeltaEncoder, aD as DeltaSnapshot, aE as Difference, aF as DreamSimulator, aG as DreamSimulatorConfig, aH as Duration, aI as Duty, aJ as ESCALATION_DEMAND, aK as EffectorDeclaration, aL as EffectorEntry, E as EffectorHandler, aM as EffectorResult, aN as EffectorSpec, aO as EmbeddingProvider, aP as EmpathySimulator, aQ as EmpathySimulatorConfig, aR as EnergyRegulator, aS as EnergyRegulatorConfig, aT as EngineRegistry, aU as EngineResult, aV as Envelope, aW as EpisodicConsolidator, aX as EpisodicConsolidatorConfig, aY as EventBus, aZ as EventBusConfig, a_ as EventFilter, a$ as EventHandler, b0 as EventPayload, b1 as ExecutiveEngine, b2 as ExecutiveEngineConfig, b3 as Exteroception, b4 as ExteroceptionConfig, b5 as ForgettingCurve, b6 as ForgettingCurveConfig, b7 as Found, b8 as FrustrationEvaluator, b9 as FrustrationEvaluatorConfig, ba as GENESIS_HASH, bb as GoalManager, bc as GoalManagerConfig, bd as GustationEngine, be as InboundMessageEnvelope, bf as InboundPerceptEnvelope, bg as InhibitionController, bh as InhibitionControllerConfig, bi as Interoception, bj as InteroceptionConfig, bk as IntrospectionEngine, bl as IntrospectionEngineConfig, bm as KNOWN_PROVIDERS, bn as KindDescription, bo as KindView, bp as KnownEntityTracker, bq as KnownEntityTrackerConfig, br as KnownProvider, bs as LLMCallMeta, bt as LLMCompletionRecord, bu as LLMCompletionSink, bv as LLMProvider, bw as LLMWire, bx as LossEvaluator, by as LossEvaluatorConfig, bz as MessageEnvelope, bA as MetricCollector, bB as MetricPoint, bC as MinimalContext, bD as MockEmbedder, bE as ModelPrice, bF as ModelRoute, bG as ModelRouter, bH as MoralEvaluator, bI as MoralEvaluatorConfig, bJ as MotorSchemaExecutor, bK as NULL_ARBITER, bL as NULL_ROUTER, bM as Named, bN as NoveltyDetector, bO as NoveltyDetectorConfig, bP as OlfactionEngine, bQ as OpenAICompatibleEmbedder, bR as Orchestrator, bS as OrchestratorConfig, bT as OutboxMessage, bU as PMABehavioral, bV as PMABelief, bW as PMAEmotionalBaseline, bX as PMAEvalHarness, bY as PMAGoal, bZ as PMAIdentity, b_ as PMAProbe, b$ as PMASnapshot, c0 as PerceptEnvelope, c1 as PersonaConsolidator, c2 as PersonaConsolidatorConfig, c3 as PlanningEngine, c4 as PlanningEngineConfig, c5 as PolicyCounterfactual, c6 as Position, c7 as PriceTable, c8 as ProviderCredential, c9 as RECORD_CHAIN, ca as ReafferenceEngine, cb as ReconstructionFidelityReport, cc as ReconstructionFidelityScores, cd as RecordChain, ce as RecordStream, cf as RecordUsageInput, cg as RelationView, ch as ReplayComparison, ci as ReplayConfig, cj as ReplayDifference, ck as ReplayManager, cl as ReplayMetadata, cm as ReplayRecord, cn as ReplayRecorder, co as ReplaySession, cp as ReplyEnvelope, cq as ReputationTracker, cr as ReputationTrackerConfig, cs as RequestFields, ct as RequestFieldsTable, cu as RewardEvaluator, cv as RewardEvaluatorConfig, cw as RoutingRule, cx as Scenario, cy as ScenarioConfig, cz as ScenarioValidationResult, cA as SchemaPrecondition, cB as SelfModelUpdater, cC as SelfModelUpdaterConfig, cD as SemanticIntegrator, cE as SemanticIntegratorConfig, cF as SensoryInput, cG as SensorySignal, cH as SerializationConfig, cI as SerializationFormat, cJ as SerializedEntity, cK as SerializedState, cL as Serializer, cM as SessionLogEnvelope, cN as SharedFile, cO as SignalProvenance, S as SignalReferent, cP as Simulation, cQ as SimulationClock, cR as SimulationConfig, cS as SimulationEngine, cT as SimulationEventBase, cU as SimulationEventListener, cV as SleepPressureConfig, cW as SleepPressureRegulator, cX as SocialPerception, cY as SocialPerceptionConfig, cZ as SomatosensationEngine, c_ as SpacedRepetition, c$ as SpacedRepetitionConfig, d0 as StateSnapshot, d1 as Stimulus, d2 as StorageAdapter, d3 as StressRegulator, d4 as StressRegulatorConfig, d5 as TableRouter, d6 as TaskSwitcher, d7 as TaskSwitcherConfig, d8 as TextMessage, d9 as TheoryOfMind, da as TheoryOfMindConfig, db as ThingView, dc as ThreatEvaluator, dd as ThreatEvaluatorConfig, de as TickListener, df as TokenLedgerRecord, dg as TokenReportEnvelope, dh as TokenTracker, di as TokenTrackerConfig, dj as TokenUsage, dk as Transduced, dl as VectorIndex, dm as VectorMemoryAdapter, dn as VectorMemoryConfig, dp as VectorQueryFilter, dq as VectorQueryResult, dr as VectorRecord, ds as VisionEngine, dt as VoiceChunk, W as Will, du as WillAffect, dv as WillBudget, dw as WillConfig, dx as WillEffectorAct, dy as WillEnergy, dz as WillInstance, dA as WillMessage, dB as WillStateSummary, dC as WillStatus, dD as WillStem, dE as WillSummary, dF as WorkingMemory, dG as WorkingMemoryConfig, dH as WorldView, dI as asFinality, dJ as asProvenance, dK as assembleMind, dL as canonical, dM as chainRouters, dN as clearCompletionRecorder, dO as defaultBaseFor, dP as effectorInvocation, dQ as effectorInvocationEnvelope, dR as finalityOf, dS as getCompletionRecorder, dT as isNullArbiter, dU as isNullRouter, dV as knownWireFor, dW as recordHash, dX as resolvePricing, dY as setCompletionRecorder, dZ as verifyChain, d_ as viewWorld } from './will-CE3RDeGR.js';

/**
 * Creates a Mulberry32 PRNG from the given seed.
 * Mulberry32 is a fast, high-quality 32-bit generator
 * with a full 2^32 period.
 */
declare function createPRNG(seed: number): SeededPRNG;
/**
 * Creates a minimal SimulationContext with required prng.
 * Use for standalone operations (tests, step calls) where a full
 * simulation is not running.
 */
declare function createContext(simulationId: string, runId: string, seed?: number): SimulationContext;

/**
 * Distributed simulation support for multi-node execution.
 * Supports partitioning by entity type, geographic region, or custom sharding.
 */

type ShardStrategy = 'by-entity-type' | 'by-entity-id-hash' | 'by-region' | 'custom';
type ConsistencyLevel = 'strong' | 'eventual' | 'causal';
type DeliveryGuarantee = 'at-most-once' | 'at-least-once' | 'exactly-once';
interface ShardConfig {
    index: number;
    total: number;
    strategy: ShardStrategy;
    entityTypes?: string[];
    regionBounds?: {
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
    };
}
interface DistributedNodeConfig {
    nodeId: string;
    shard: ShardConfig;
    coordinatorUrl?: string;
    heartbeatIntervalMs?: number;
    syncIntervalMs?: number;
    consistencyLevel?: ConsistencyLevel;
}
interface DistributedEvent<T = unknown> extends SimulationEvent<T, {
    originatingNode: string;
    shardIndex: number;
    isCrossShard: boolean;
    targetShard?: number;
}> {
}
interface CrossShardQuery {
    type: 'get-entity' | 'get-entities-by-type' | 'get-metric';
    entityId?: string;
    entityType?: string;
    metricKey?: string;
    shardTarget?: number;
}
interface CrossShardResult {
    success: boolean;
    data: unknown;
    fromNode: string;
    timestamp: Timestamp;
}
interface PartitionRouter {
    getShardForEntity(entity: SimulationEntity, totalShards: number): number;
    getShardForMetric(metricKey: string, totalShards: number): number;
    isLocalEntity(entityId: string, shardConfig: ShardConfig): boolean;
}
declare class ConsistentHashRouter implements PartitionRouter {
    private _virtualNodes;
    constructor(virtualNodes?: number);
    getShardForEntity(entity: SimulationEntity, totalShards: number): number;
    getShardForMetric(metricKey: string, totalShards: number): number;
    isLocalEntity(entityId: string, shardConfig: ShardConfig): boolean;
    private _hashToShard;
    /**
     * Use FNV-1a hash for better distribution.
     * Replaces the weak djb2 variant.
     */
    private _hash;
}
declare class DefaultPartitionRouter implements PartitionRouter {
    private _strategy;
    private _regionSize;
    constructor(strategy?: ShardStrategy, regionSize?: number);
    getShardForEntity(entity: SimulationEntity, totalShards: number): number;
    getShardForMetric(metricKey: string, totalShards: number): number;
    isLocalEntity(entityId: string, shardConfig: ShardConfig): boolean;
    private _hash;
}
/**
 * Transport interface with timeout, retry, circuit breaker
 * semantics, and delivery guarantees.
 */
interface CrossShardTransport {
    send(targetNode: string, event: DistributedEvent, context: SimulationContext): Promise<void>;
    broadcast(event: DistributedEvent, context: SimulationContext): Promise<void>;
    query(targetNode: string, query: CrossShardQuery, timeoutMs?: number): Promise<CrossShardResult>;
    registerHandler(handler: CrossShardHandler): void;
    /** Configure delivery guarantee for subsequent sends. */
    setDeliveryGuarantee(guarantee: DeliveryGuarantee): void;
    /** Configure retry policy. */
    setRetryPolicy(maxRetries: number, backoffMs: number): void;
    /** Returns circuit breaker status for a node. */
    isCircuitOpen(nodeId: string): boolean;
    /** Reset circuit breaker for a node. */
    resetCircuit(nodeId: string): void;
}
type CrossShardHandler = (event: DistributedEvent, context: SimulationContext) => Promise<void>;
declare class LocalTransport implements CrossShardTransport {
    private _nodes;
    private _handlers;
    private _deliveryGuarantee;
    private _maxRetries;
    private _backoffMs;
    private _circuitBreakers;
    registerNode(nodeId: string, transport: LocalTransportNode): void;
    send(targetNode: string, event: DistributedEvent, context: SimulationContext): Promise<void>;
    broadcast(event: DistributedEvent, context: SimulationContext): Promise<void>;
    query(targetNode: string, query: CrossShardQuery, timeoutMs?: number): Promise<CrossShardResult>;
    registerHandler(handler: CrossShardHandler): void;
    setDeliveryGuarantee(guarantee: DeliveryGuarantee): void;
    setRetryPolicy(maxRetries: number, backoffMs: number): void;
    isCircuitOpen(nodeId: string): boolean;
    resetCircuit(nodeId: string): void;
    private _recordSuccess;
    private _recordFailure;
    private _delay;
    _dispatch(event: DistributedEvent, context: SimulationContext): Promise<void>;
}
interface LocalTransportNode {
    receive(event: DistributedEvent, context: SimulationContext): Promise<void>;
    handleQuery(query: CrossShardQuery): Promise<CrossShardResult>;
}
declare class DistributedStateManager implements StateManager, LocalTransportNode {
    private _localState;
    private _router;
    private _shardConfig;
    private _transport;
    private _nodeId;
    private _pendingCrossShardEvents;
    private _syncInterval;
    constructor(localState: StateManager, router: PartitionRouter, shardConfig: ShardConfig, transport: LocalTransport, nodeId: string, syncIntervalMs?: number);
    get currentTick(): Tick;
    get currentTime(): Timestamp;
    updateClock(tick: Tick, time: Timestamp): void;
    getEntity<T extends SimulationEntity>(id: string): T | undefined;
    /**
     * Async cross-shard entity access.
     * Returns undefined for entities not found on the target shard.
     */
    getEntityAsync<T extends SimulationEntity>(id: string): Promise<T | undefined>;
    setEntity(entity: SimulationEntity): void;
    deleteEntity(id: string): boolean;
    getAllEntities(): IterableIterator<SimulationEntity>;
    getEntitiesByType(type: string): SimulationEntity[];
    getMetric(key: string): number | undefined;
    setMetric(key: string, value: number): void;
    incrementMetric(key: string, delta?: number): number;
    snapshot(): SimulationState;
    restore(snapshot: SimulationState, options?: RestoreOptions): void;
    applyCommands(commands: StateCommands): void;
    clear(): void;
    receive(event: DistributedEvent, _context: SimulationContext): Promise<void>;
    handleQuery(query: CrossShardQuery): Promise<CrossShardResult>;
    flushPendingEvents(): DistributedEvent[];
    private _sync;
    destroy(): void;
}
declare class DistributedOrchestrator {
    private _nodes;
    private _router;
    private _transport;
    private _coordinatorId;
    constructor(router?: PartitionRouter);
    addNode(config: DistributedNodeConfig, localState: StateManager): DistributedNode;
    getNode(nodeId: string): DistributedNode | undefined;
    getAllNodes(): DistributedNode[];
    broadcast(event: DistributedEvent, context: SimulationContext): Promise<void>;
    sendToShard(shardIndex: number, event: DistributedEvent, context: SimulationContext): Promise<void>;
}
interface DistributedNode {
    nodeId: string;
    shard: ShardConfig;
    stateManager: DistributedStateManager;
    transport: CrossShardTransport;
    status: 'active' | 'standby' | 'failed';
}

/**
 * Injectable diagnostic logger for the Will library.
 *
 * Will is embedded inside a host process (the API server, the dev runner,
 * tests). A library has no business deciding where diagnostic output goes,
 * so every internal `console.*` call routes through this seam instead. The
 * host installs its own sink once at startup via `setLogger()`; everything
 * downstream calls `logger.info()/warn()/error()/debug()` and never touches
 * `console` directly.
 *
 * This is deliberately NOT the same thing as `SessionLogger` (stem/tracts),
 * which writes the structured NDJSON cognitive event stream. This logger is
 * for unstructured operational diagnostics — "rate limited, retrying",
 * "S3 upload failed", "engine X skipped" — the lines that used to be
 * `console.warn`.
 *
 * Default behaviour is identical to the previous direct `console.*` usage:
 * `ConsoleLogger` forwards each level to the matching console method, so
 * installing nothing changes nothing.
 *
 * Usage:
 *   import { logger } from '#core/logger'
 *   logger.warn('[LLMGate] rate limited — retrying')
 *
 *   // host, once at startup:
 *   import { setLogger } from 'will'
 *   setLogger(myStructuredLogger)
 */
interface Logger {
    debug(message?: unknown, ...args: unknown[]): void;
    info(message?: unknown, ...args: unknown[]): void;
    warn(message?: unknown, ...args: unknown[]): void;
    error(message?: unknown, ...args: unknown[]): void;
}
/**
 * Default sink: forwards to the global console. `debug` → console.debug,
 * `info` → console.info (stdout, same channel as the old console.log calls),
 * `warn`/`error` → their console equivalents (stderr). Behaviour matches the
 * pre-refactor direct console usage exactly.
 */
declare class ConsoleLogger implements Logger {
    debug(message?: unknown, ...args: unknown[]): void;
    info(message?: unknown, ...args: unknown[]): void;
    warn(message?: unknown, ...args: unknown[]): void;
    error(message?: unknown, ...args: unknown[]): void;
}
/**
 * No-op sink — useful for tests or hosts that want Will to stay silent.
 */
declare class SilentLogger implements Logger {
    debug(): void;
    info(): void;
    warn(): void;
    error(): void;
}
/**
 * Stable indirection object. Callers import this and call `logger.info(...)`;
 * `setLogger()` re-points the underlying sink without callers re-importing.
 */
declare const logger: Logger;
/** Install a custom sink for all subsequent Will diagnostic logging. */
declare function setLogger(next: Logger): void;
/** Reset to the default console sink. Primarily for tests. */
declare function resetLogger(): void;
/** The currently-installed sink (the real object, not the indirection). */
declare function getLogger(): Logger;

/**
 * Validates async engine reasoning footprints against current state.
 * Detects read-after-write and write-after-write conflicts that occur
 * when an engine reasons on a stale snapshot while the world advances.
 */

declare class ConflictDetector {
    /**
     * Check a reasoning footprint against the current state snapshot.
     * Returns a detailed conflict report.
     */
    detect(footprint: ReasoningFootprint, currentState: ReadonlySimulationState): ConflictReport;
    /**
     * Resolve conflicts using the specified strategy.
     */
    resolve(report: ConflictReport, strategy?: ConflictStrategy): ConflictResolution;
    /**
     * Attempt to apply a non-conflicting subset of commands.
     * Only includes entity sets and metric sets that don't touch conflicted entities.
     */
    private _merge;
}

/** Decides how emit() resolves an ack for a given envelope. Default: acked via callback. */
type AckPolicy = (env: OutboundEnvelope) => AckResult;
declare class LoopbackTransport implements ExternalTransport {
    /** Every envelope passed to emit(), in order — inspect in tests. */
    readonly sent: OutboundEnvelope[];
    private _connected;
    private _ackPolicy;
    private readonly _inboundHandlers;
    private readonly _statusHandlers;
    constructor(ackPolicy?: AckPolicy);
    get connected(): boolean;
    emit(env: OutboundEnvelope): Promise<AckResult>;
    onInbound(handler: (env: InboundEnvelope) => void): () => void;
    onStatus(handler: (s: TransportStatus) => void): () => void;
    close(): void;
    /** Simulate the peer sending an inbound envelope to the Will. */
    injectInbound(env: InboundEnvelope): void;
    /** Flip connection state and notify status handlers. */
    setConnected(connected: boolean): void;
    /** Swap the ack policy mid-test (e.g. to simulate timeouts then recovery). */
    setAckPolicy(policy: AckPolicy): void;
    /** Convenience: only the envelopes on a given channel. */
    sentOn<T extends OutboundEnvelope['channel']>(channel: T): Extract<OutboundEnvelope, {
        channel: T;
    }>[];
}

/** Minimal surface of a socket.io client we depend on — keeps us decoupled from the dep's types. */
interface SocketLike {
    connected: boolean;
    on(event: string, handler: (...args: any[]) => void): void;
    emit(event: string, payload: unknown, ack?: (response: unknown) => void): void;
    disconnect(): void;
}
interface SocketIoTransportOptions {
    /** socket.io server URL (e.g. wss://host or http://host:port). */
    url: string;
    /** This Will's id — sent as auth + routing key. */
    willId: string;
    /** Optional auth token sent in the socket.io handshake. */
    token?: string;
    /** Default ack timeout for emit() in ms. Default 5000. */
    ackTimeoutMs?: number;
    /**
     * Override the socket factory — inject a fake in tests, or customize the
     * socket.io connection. When omitted, `socket.io-client` is dynamically
     * imported and `io(url, { auth })` is called.
     */
    socketFactory?: (url: string, opts: {
        auth: {
            willId: string;
            token?: string;
        };
    }) => SocketLike | Promise<SocketLike>;
}
declare class SocketIoTransport implements ExternalTransport {
    private readonly _opts;
    private _socket;
    private _connecting;
    private _seq;
    private readonly _inboundHandlers;
    private readonly _statusHandlers;
    constructor(_opts: SocketIoTransportOptions);
    get connected(): boolean;
    emit(env: OutboundEnvelope, opts?: {
        ackTimeoutMs?: number;
    }): Promise<AckResult>;
    onInbound(handler: (env: InboundEnvelope) => void): () => void;
    onStatus(handler: (s: TransportStatus) => void): () => void;
    close(): void;
    private _ensureSocket;
    private _connect;
    private _defaultFactory;
    /** Attach socket.io event handlers that feed the inbound + status streams. */
    private _wire;
    private _emitInbound;
    private _notifyStatus;
    private _deliveryAck;
    private _resultAck;
}

/** Channels a consumer can filter on (any OutboundEnvelope channel, or '*'). */
type StreamChannel = OutboundEnvelope['channel'] | '*';
type OutboundListener = (env: OutboundEnvelope) => void;
declare class StreamTransport implements ExternalTransport {
    readonly willId: string;
    private _connected;
    private readonly _outbound;
    private readonly _outboundByCh;
    private readonly _inboundHandlers;
    private readonly _statusHandlers;
    constructor(willId?: string);
    get connected(): boolean;
    /**
     * Deliver an outbound envelope to subscribers. In-process and synchronous, so
     * it resolves immediately (`via: 'event'`) — there is no remote peer to ack.
     * A listener that throws is isolated; it can never break the tick loop.
     */
    emit(env: OutboundEnvelope): Promise<AckResult>;
    /** Subscribe to every outbound envelope. Returns an unsubscribe function. */
    subscribe(listener: OutboundListener): () => void;
    /**
     * Subscribe to a single channel (e.g. `'token_report'`, `'session_log'`,
     * `'reply'`) or `'*'` for all. Returns an unsubscribe function.
     */
    on(channel: StreamChannel, listener: OutboundListener): () => void;
    /**
     * Inject an inbound envelope (message, percept, ack) into the Will. The stem
     * enqueues it onto the tick-stamped InboundQueue and applies it deterministically
     * on tick — this method itself never touches simulation state.
     */
    injectInbound(env: InboundEnvelope): void;
    onInbound(handler: (env: InboundEnvelope) => void): () => void;
    onStatus(handler: (s: TransportStatus) => void): () => void;
    /** Notify status subscribers (e.g. flip to 'disconnected' in a test). */
    setStatus(status: TransportStatus): void;
    close(): void;
    /** Total active outbound listeners (diagnostics/tests). */
    get listenerCount(): number;
    private _dispatch;
}
/**
 * Whether producers should ALSO write their telemetry to local files.
 *
 * Files are a development convenience only. In production the stream/transport is
 * the single source of truth and the consumer owns persistence.
 *
 * - `WILL_FILE_LOGS=true|1|false|0` — explicit override (wins).
 * - otherwise: on when `NODE_ENV` is neither `production` nor `test`.
 */
declare function fileLoggingEnabled(): boolean;

/**
 * Number of ticks an undelivered outbox message survives before it is
 * expired. Override via WILL_OUTBOX_TTL_TICKS. Default: 100 ticks.
 */
declare const OUTBOX_TTL_TICKS: number;

/** A digest as `anchor()` was handed it, with the signature if one was made. */
interface AnchoredDigest {
    readonly digest: {
        readonly willId: string;
        readonly tick: number;
        readonly streamHeads: {
            readonly records: string;
        };
        readonly meta: {
            readonly chain: string;
            readonly seq: number;
        };
    };
    readonly signature?: string;
}
interface DigestCheck {
    readonly tick: number;
    readonly seq: number;
    readonly ok: boolean;
    readonly reason?: string;
}
interface RecordsReport {
    /** The chain verified and every digest checked. */
    readonly ok: boolean;
    readonly entries: number;
    readonly chain: ChainVerification;
    readonly digests: readonly DigestCheck[];
    /** The last entry a good digest covers; `null` when none does. */
    readonly anchoredThrough: number | null;
    /** Entries after it: what could still be rewritten without detection. */
    readonly unanchored: number;
}
interface VerifyOptions {
    /** Where a continued chain's records begin: the head before the first one kept. */
    readonly from?: ChainHead;
    readonly digests?: readonly AnchoredDigest[];
    /**
     * Checks a signature over `canonical(digest)`. When given, every digest must
     * carry one that it accepts.
     */
    readonly verify?: (material: string, signature: string) => boolean;
}
declare function verifyRecords(entries: readonly ChainEntry[], opts?: VerifyOptions): RecordsReport;

/** One JSON value per non-empty line. */
declare function readJsonLines<T>(path: string): T[];
interface FileAnchoringOptions {
    readonly every: number;
    readonly sign?: (material: string) => string;
    /** Also publish each digest somewhere the operator cannot rewrite. Not awaited. */
    readonly publish?: (digest: RecordDigest, signature?: string) => void | Promise<void>;
}
declare function fileAnchoring(dir: string, opts: FileAnchoringOptions): AnchoringOptions;
/** Sign `canonical(digest)` with an Ed25519 private key (PEM). Base64 out. */
declare function ed25519Signer(privateKeyPem: string): (material: string) => string;
/** Check a base64 signature with an Ed25519 public key (PEM). */
declare function ed25519Verifier(publicKeyPem: string): (material: string, signature: string) => boolean;

interface ReplayDivergence {
    readonly seq: number;
    readonly reason: string;
    readonly expected?: unknown;
    readonly produced?: unknown;
}
interface ReplayReport {
    /** Every entry of the original was reproduced. */
    readonly reproduced: boolean;
    /** The last entry reproduced. */
    readonly through: number;
    /** The original's last entry. */
    readonly last: number;
    readonly divergence?: ReplayDivergence;
    /** Outputs whose record was shredded: compared by stream and tick only. */
    readonly shredded: number;
    /** Why the chain could not be replayed at all. */
    readonly refused?: string;
}
interface ReplayOptions {
    /** Longest a tick may run before the replay is called stalled. Default 30 s. */
    readonly stallMs?: number;
    /** Keep the engine's own logging. Off by default: a replay is a check, not a run. */
    readonly verbose?: boolean;
}
/**
 * Re-execute the mind whose chain `entries` is, and report the first place it
 * does not reproduce. `entries` begins at a genesis: a chain's first entry, or
 * the entry a woken Will continued it with. A chain a mind continued across
 * processes holds one genesis per process; each is replayed from its own, in
 * order, since each was a mind raised afresh from its starting state.
 */
declare function replayChain(entries: readonly ChainEntry[], opts?: ReplayOptions): Promise<ReplayReport>;

interface WorldProfile extends WorldDescription {
    id: string;
    name: string;
    description: string;
    /** Effectors pre-granted when this profile is active. */
    effectors: string[];
}
/** Register a world profile. Built-in profiles register on module import. */
declare function registerProfile(profile: WorldProfile): void;
/** Resolve a profile by id. Returns undefined if not registered. */
declare function resolveProfile(id: string): WorldProfile | undefined;
/** List all registered profile ids. */
declare function listProfiles(): string[];

interface WorldGuardResult {
    ok: boolean;
    errors: string[];
    warnings: string[];
    /** The description as it may be held. */
    world: WorldDescription;
}
declare function validateWorld(said: WorldDescription): WorldGuardResult;

/** A bound on one parameter. Checked in declaration order: max, min, equals, oneOf. */
interface ParamConstraint {
    max?: number;
    min?: number;
    equals?: unknown;
    oneOf?: readonly unknown[];
}
/**
 * One rule. `schema`/`target` scope it (omitted ⇒ matches any); the FIRST rule
 * whose scope matches decides, so order is policy.
 *
 * `require` is meaningful with `decision: 'allow'` only: the scope matched, and
 * these constraints must hold for the allow to stand. A violation flips the
 * verdict to deny — carrying the counterfactual — with finality 'parameter',
 * because the ability itself was permitted and only these arguments were not.
 *
 * A rule with `decision: 'deny'` and no `require` is a flat class-level ban;
 * it reports finality 'class' unless told otherwise.
 */
interface PolicyRule {
    schema?: string;
    target?: string;
    decision: PolicyDecision;
    require?: Record<string, ParamConstraint>;
    reasonCode?: string;
    finality?: DenialFinality;
}
interface RuleTableOptions {
    rules: readonly PolicyRule[];
    /**
     * The verdict when NO rule matches. Required — deliberately not defaulted.
     * A policy component that silently defaults open is a trap; make the posture
     * an explicit decision at the call site. 'deny' is fail-closed and is the
     * right choice once a rule set is complete.
     */
    fallthrough: PolicyDecision;
    /** Recorded with every verdict for audit. Defaults to 'rule-table'. */
    name?: string;
}
declare class RuleTableArbiter implements PolicyArbiter {
    readonly name: string;
    private readonly _rules;
    private readonly _fallthrough;
    constructor(opts: RuleTableOptions);
    evaluate(invocation: PolicyInvocation): Verdict;
}

export { type AckPolicy, AckResult, type AnchoredDigest, AnchoringOptions, ChainEntry, ChainHead, ChainVerification, ConflictDetector, ConflictReport, ConflictResolution, ConflictStrategy, ConsistentHashRouter, ConsoleLogger, type CrossShardQuery, type CrossShardResult, type CrossShardTransport, DefaultPartitionRouter, type DeliveryGuarantee, DenialFinality, type DigestCheck, type DistributedEvent, type DistributedNode, type DistributedNodeConfig, DistributedOrchestrator, DistributedStateManager, ExternalTransport, type FileAnchoringOptions, InboundEnvelope, LocalTransport, type Logger, LoopbackTransport, OUTBOX_TTL_TICKS, OutboundEnvelope, type OutboundListener, type ParamConstraint, type PartitionRouter, PolicyArbiter, PolicyDecision, PolicyInvocation, type PolicyRule, ReasoningFootprint, RecordDigest, type RecordsReport, type ReplayDivergence, type ReplayOptions, type ReplayReport, RestoreOptions, RuleTableArbiter, type RuleTableOptions, type ShardConfig, type ShardStrategy, SilentLogger, SimulationContext, SimulationEntity, SimulationEvent, SimulationState, SocketIoTransport, type SocketIoTransportOptions, type SocketLike, StateManager, type StreamChannel, StreamTransport, Tick, Timestamp, TransportStatus, Verdict, type VerifyOptions, WorldDescription, type WorldGuardResult, type WorldProfile, createContext, createPRNG, ed25519Signer, ed25519Verifier, fileAnchoring, fileLoggingEnabled, getLogger, listProfiles, logger, readJsonLines, registerProfile, replayChain, resetLogger, resolveProfile, setLogger, validateWorld, verifyRecords };
