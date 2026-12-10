import { S as SimulationContext, a as SeededPRNG, b as SimulationEntity, T as Timestamp, c as SimulationEvent, d as StateManager, e as Tick, f as SimulationState, R as RestoreOptions, g as StateCommands, h as ReasoningFootprint, i as ReadonlySimulationState, C as ConflictReport, j as ConflictStrategy, k as ConflictResolution, O as OutboundEnvelope, A as AckResult, l as ExternalTransport, I as InboundEnvelope, m as TransportStatus, n as ChainVerification, o as ChainHead, p as ChainEntry, q as RecordDigest, r as AnchoringOptions, P as PolicyDecision, D as DenialFinality, s as PolicyArbiter, t as PolicyInvocation, V as Verdict } from './will-BLtmozJ8.js';
export { u as AckEnvelope, v as ActionRequest, w as ActionResult, x as ActionSelector, y as ActivityEnvelope, z as ActivityEvent, B as ActivityEventHandler, F as AestheticEvaluator, G as AestheticEvaluatorConfig, H as AffectiveBlender, J as AffectiveBlenderConfig, K as AffordanceSynthesizer, L as AsyncEngine, M as AsyncEngineConfig, N as AttachmentEvaluator, Q as AttachmentEvaluatorConfig, U as AttentionAllocator, X as AttentionAllocatorConfig, Y as AuditionEngine, Z as AutobiographicalNarrator, _ as AutobiographicalNarratorConfig, $ as BACKGROUND_DEMAND, a0 as BehavioralProbeResult, a1 as BiasDetector, a2 as BiasDetectorConfig, a3 as BunStorageAdapter, a4 as ChunkEnvelope, a5 as CircadianConfig, a6 as CircadianOscillator, a7 as ClockConfig, a8 as Cognition, a9 as CognitiveHealth, aa as ConfidenceCalibrator, ab as ConfidenceCalibratorConfig, ac as Coordinates, ad as CreateWillOptions, ae as DefaultEventBus, af as DefaultMetricCollector, ag as DefaultOrchestrator, ah as DefaultReplayRecorder, ai as DefaultReplaySession, aj as DefaultScenario, ak as DefaultSerializer, al as DefaultSimulation, am as DefaultSimulationClock, an as DefaultStateManager, ao as DefaultVectorMemoryAdapter, ap as DeliberationEngine, aq as DeltaEncoder, ar as DeltaSnapshot, as as DreamSimulator, at as DreamSimulatorConfig, au as Duration, av as ESCALATION_DEMAND, aw as EffectorDeclaration, ax as EffectorEntry, E as EffectorHandler, ay as EffectorResult, az as EffectorSpec, aA as EmbeddingProvider, aB as EmpathySimulator, aC as EmpathySimulatorConfig, aD as EnergyRegulator, aE as EnergyRegulatorConfig, aF as EngineRegistry, aG as EngineResult, aH as Envelope, aI as EpisodicConsolidator, aJ as EpisodicConsolidatorConfig, aK as EventBus, aL as EventBusConfig, aM as EventFilter, aN as EventHandler, aO as EventPayload, aP as ExecutiveEngine, aQ as ExecutiveEngineConfig, aR as Exteroception, aS as ExteroceptionConfig, aT as ForgettingCurve, aU as ForgettingCurveConfig, aV as FrustrationEvaluator, aW as FrustrationEvaluatorConfig, aX as GENESIS_HASH, aY as GoalManager, aZ as GoalManagerConfig, a_ as GustationEngine, a$ as InboundMessageEnvelope, b0 as InboundPerceptEnvelope, b1 as InhibitionController, b2 as InhibitionControllerConfig, b3 as Interoception, b4 as InteroceptionConfig, b5 as IntrospectionEngine, b6 as IntrospectionEngineConfig, b7 as KNOWN_PROVIDERS, b8 as KnownEntityTracker, b9 as KnownEntityTrackerConfig, ba as KnownProvider, bb as LLMCallMeta, bc as LLMCompletionRecord, bd as LLMCompletionSink, be as LLMProvider, bf as LLMWire, bg as LossEvaluator, bh as LossEvaluatorConfig, bi as MessageEnvelope, bj as MetricCollector, bk as MetricPoint, bl as MinimalContext, bm as MockEmbedder, bn as ModelPrice, bo as ModelRoute, bp as ModelRouter, bq as MoralEvaluator, br as MoralEvaluatorConfig, bs as MotorSchemaExecutor, bt as NULL_ARBITER, bu as NULL_ROUTER, bv as NoveltyDetector, bw as NoveltyDetectorConfig, bx as OlfactionEngine, by as OpenAICompatibleEmbedder, bz as Orchestrator, bA as OrchestratorConfig, bB as OutboxMessage, bC as PMABehavioral, bD as PMABelief, bE as PMAEmotionalBaseline, bF as PMAEvalHarness, bG as PMAGoal, bH as PMAIdentity, bI as PMAProbe, bJ as PMASnapshot, bK as PerceptEnvelope, bL as PersonaConsolidator, bM as PersonaConsolidatorConfig, bN as PlanningEngine, bO as PlanningEngineConfig, bP as PolicyCounterfactual, bQ as PriceTable, bR as ProviderCredential, bS as RECORD_CHAIN, bT as ReafferenceEngine, bU as ReconstructionFidelityReport, bV as ReconstructionFidelityScores, bW as RecordChain, bX as RecordStream, bY as RecordUsageInput, bZ as ReplayComparison, b_ as ReplayConfig, b$ as ReplayDifference, c0 as ReplayManager, c1 as ReplayMetadata, c2 as ReplayRecord, c3 as ReplayRecorder, c4 as ReplaySession, c5 as ReplyEnvelope, c6 as ReputationTracker, c7 as ReputationTrackerConfig, c8 as RewardEvaluator, c9 as RewardEvaluatorConfig, ca as RoutingRule, cb as Scenario, cc as ScenarioConfig, cd as ScenarioValidationResult, ce as SchemaPrecondition, cf as SelfModelUpdater, cg as SelfModelUpdaterConfig, ch as SemanticIntegrator, ci as SemanticIntegratorConfig, cj as SensoryInput, ck as SensorySignal, cl as SerializationConfig, cm as SerializationFormat, cn as SerializedEntity, co as SerializedState, cp as Serializer, cq as SessionLogEnvelope, cr as SharedFile, cs as SignalProvenance, ct as Simulation, cu as SimulationClock, cv as SimulationConfig, cw as SimulationEngine, cx as SimulationEventBase, cy as SimulationEventListener, cz as SleepPressureConfig, cA as SleepPressureRegulator, cB as SocialPerception, cC as SocialPerceptionConfig, cD as SomatosensationEngine, cE as SpacedRepetition, cF as SpacedRepetitionConfig, cG as StateSnapshot, cH as Stimulus, cI as StorageAdapter, cJ as StressRegulator, cK as StressRegulatorConfig, cL as TableRouter, cM as TaskSwitcher, cN as TaskSwitcherConfig, cO as TextMessage, cP as TheoryOfMind, cQ as TheoryOfMindConfig, cR as ThreatEvaluator, cS as ThreatEvaluatorConfig, cT as TickListener, cU as TokenLedgerRecord, cV as TokenReportEnvelope, cW as TokenTracker, cX as TokenTrackerConfig, cY as TokenUsage, cZ as Transduced, c_ as VectorIndex, c$ as VectorMemoryAdapter, d0 as VectorMemoryConfig, d1 as VectorQueryFilter, d2 as VectorQueryResult, d3 as VectorRecord, d4 as VisionEngine, d5 as VoiceChunk, W as Will, d6 as WillAffect, d7 as WillConfig, d8 as WillEffectorAct, d9 as WillInstance, da as WillMessage, db as WillStateSummary, dc as WillStatus, dd as WillStem, de as WillSummary, df as WorkingMemory, dg as WorkingMemoryConfig, dh as WorldEntity, di as WorldInterface, dj as asFinality, dk as asProvenance, dl as assembleMind, dm as canonical, dn as chainRouters, dp as clearCompletionRecorder, dq as defaultBaseFor, dr as effectorInvocation, ds as effectorInvocationEnvelope, dt as finalityOf, du as getCompletionRecorder, dv as isNullArbiter, dw as isNullRouter, dx as knownWireFor, dy as recordHash, dz as resolvePricing, dA as setCompletionRecorder, dB as verifyChain } from './will-BLtmozJ8.js';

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

interface WorldProfile {
    id: string;
    name: string;
    description: string;
    /** Effectors pre-granted when this profile is active. */
    effectors: string[];
    /**
     * Appended to the executive prompt under "## My Environment".
     * Tells the Will what world it inhabits and how to behave in it.
     */
    context: string;
}
/** Resolve a profile by id. Returns undefined if not registered. */
declare function resolveProfile(id: string): WorldProfile | undefined;
/** List all registered profile ids. */
declare function listProfiles(): string[];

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

export { type AckPolicy, AckResult, type AnchoredDigest, AnchoringOptions, ChainEntry, ChainHead, ChainVerification, ConflictDetector, ConflictReport, ConflictResolution, ConflictStrategy, ConsistentHashRouter, ConsoleLogger, type CrossShardQuery, type CrossShardResult, type CrossShardTransport, DefaultPartitionRouter, type DeliveryGuarantee, DenialFinality, type DigestCheck, type DistributedEvent, type DistributedNode, type DistributedNodeConfig, DistributedOrchestrator, DistributedStateManager, ExternalTransport, type FileAnchoringOptions, InboundEnvelope, LocalTransport, type Logger, LoopbackTransport, OUTBOX_TTL_TICKS, OutboundEnvelope, type OutboundListener, type ParamConstraint, type PartitionRouter, PolicyArbiter, PolicyDecision, PolicyInvocation, type PolicyRule, ReasoningFootprint, RecordDigest, type RecordsReport, type ReplayDivergence, type ReplayOptions, type ReplayReport, RestoreOptions, RuleTableArbiter, type RuleTableOptions, type ShardConfig, type ShardStrategy, SilentLogger, SimulationContext, SimulationEntity, SimulationEvent, SimulationState, SocketIoTransport, type SocketIoTransportOptions, type SocketLike, StateManager, type StreamChannel, StreamTransport, Tick, Timestamp, TransportStatus, Verdict, type VerifyOptions, type WorldProfile, createContext, createPRNG, ed25519Signer, ed25519Verifier, fileAnchoring, fileLoggingEnabled, getLogger, listProfiles, logger, readJsonLines, replayChain, resetLogger, resolveProfile, setLogger, verifyRecords };
