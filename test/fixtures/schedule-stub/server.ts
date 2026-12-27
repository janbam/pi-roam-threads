// Self-contained in-memory `janbam.schedule` server test fixture for `pi-roam-threads` component tests.
// Mirrors the v2 wire contract of `ActiveWakeups` and `SessionSchedules` without depending on external checkouts.

import {
	allow,
	arr,
	type Brand,
	bool,
	constant,
	defineFacet,
	EpochMs,
	epochNow,
	int,
	listOf,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	plugin,
	Server,
	SessionId,
	type Static,
	str,
	uuidv7,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { LocationChoice } from "@earendil-works/pi-roam/v1/sessions";

const schedulePlugin = plugin("janbam.schedule");

type ScheduleId = Brand<string, "janbam.schedule.schedule">;
const ScheduleId = str<ScheduleId>();
type ScheduleRunId = Brand<string, "janbam.schedule.run">;
const ScheduleRunId = str<ScheduleRunId>();

const ScheduleKind = oneOf("in", "at", "every", "cron");
const ScheduleStatus = oneOf("active", "paused", "completed", "cancelled", "expired");
const DeliveryMode = oneOf("followUp", "steer", "nextTurn");
const TargetKind = oneOf("session", "workspace");
const RunOutcome = oneOf(
	"delivered",
	"queued_next_turn",
	"skipped_busy",
	"skipped_offline",
	"spawned",
	"failed",
	"manual",
);

const ScheduleItem = obj({
	id: ScheduleId,
	shortId: str(),
	targetKind: TargetKind,
	session: nullable(SessionId),
	workspace: WorkspaceId,
	conversation: nullable(ConversationKey),
	label: str(),
	kind: ScheduleKind,
	spec: str(),
	prompt: str(),
	timezone: str(),
	intervalMs: int(),
	jitterMs: int(),
	status: ScheduleStatus,
	statusReason: str(),
	pausedByArchive: bool(),
	deliverAs: DeliveryMode,
	cancelOnUserInput: bool(),
	skipIfBusy: bool(),
	wakeSnooze: bool(),
	maxRuns: int(),
	untilAt: EpochMs,
	runCount: int(),
	skippedCount: int(),
	createdAt: EpochMs,
	updatedAt: EpochMs,
	nextRunAt: EpochMs,
	effectiveNextRunAt: EpochMs,
	lastRunAt: EpochMs,
	pendingNextTurn: bool(),
	sessionNameTemplate: str(),
	model: nullable(ModelChoice),
	location: nullable(LocationChoice),
});
type ScheduleItem = Static<typeof ScheduleItem>;

const ScheduleRun = obj({
	id: ScheduleRunId,
	scheduleId: ScheduleId,
	shortId: str(),
	label: str(),
	runNumber: int(),
	scheduledFor: EpochMs,
	firedAt: EpochMs,
	delayMs: int(),
	outcome: RunOutcome,
	spawnedSession: nullable(SessionId),
	error: str(),
});
type ScheduleRun = Static<typeof ScheduleRun>;

const GlobalPauseState = obj({
	paused: bool(),
	pausedAt: EpochMs,
	resumeAt: EpochMs,
	reason: str(),
});
type GlobalPauseState = Static<typeof GlobalPauseState>;

const WakeupSummaryRow = obj({
	session: SessionId,
	sessionName: str(),
	workspace: WorkspaceId,
	nextRunAt: EpochMs,
	activeCount: int(),
	pausedCount: int(),
	nextScheduleId: nullable(ScheduleId),
	nextShortId: str(),
	nextLabel: str(),
	nextKind: nullable(ScheduleKind),
	nextSpec: str(),
	lastWakeSnoozeAt: EpochMs,
	lastFiredAt: EpochMs,
});
type WakeupSummaryRow = Static<typeof WakeupSummaryRow>;

const CreateSessionScheduleArgs = obj({
	in: opt(str({ max: 120 })),
	at: opt(str({ max: 120 })),
	every: opt(str({ max: 120 })),
	cron: opt(str({ max: 120 })),
	timezone: opt(str({ max: 80 })),
	prompt: str({ min: 1, max: 32_000 }),
	label: opt(str({ max: 120 })),
	conversation: opt(ConversationKey),
	maxRuns: opt(int({ min: 1, max: 1_000_000 })),
	until: opt(str({ max: 120 })),
	jitter: opt(str({ max: 80 })),
	deliverAs: opt(DeliveryMode),
	cancelOnUserInput: opt(bool()),
	skipIfBusy: opt(bool()),
	wakeSnooze: opt(bool()),
});

const CreateWorkspaceJobArgs = obj({
	workspace: WorkspaceId,
	in: opt(str({ max: 120 })),
	at: opt(str({ max: 120 })),
	every: opt(str({ max: 120 })),
	cron: opt(str({ max: 120 })),
	timezone: opt(str({ max: 80 })),
	prompt: str({ min: 1, max: 32_000 }),
	label: opt(str({ max: 120 })),
	sessionNameTemplate: opt(str({ max: 160 })),
	model: opt(nullable(ModelChoice)),
	location: opt(nullable(LocationChoice)),
	maxRuns: opt(int({ min: 1, max: 1_000_000 })),
	until: opt(str({ max: 120 })),
	jitter: opt(str({ max: 80 })),
});

const UpdateScheduleArgs = obj({
	id: str({ min: 1, max: 120 }),
	workspace: opt(WorkspaceId),
	in: opt(str({ max: 120 })),
	at: opt(str({ max: 120 })),
	every: opt(str({ max: 120 })),
	cron: opt(str({ max: 120 })),
	timezone: opt(str({ max: 80 })),
	prompt: opt(str({ min: 1, max: 32_000 })),
	label: opt(str({ max: 120 })),
	sessionNameTemplate: opt(str({ max: 160 })),
	model: opt(nullable(ModelChoice)),
	location: opt(nullable(LocationChoice)),
	maxRuns: opt(int({ min: 0, max: 1_000_000 })),
	until: opt(str({ max: 120 })),
	jitter: opt(str({ max: 80 })),
	deliverAs: opt(DeliveryMode),
	cancelOnUserInput: opt(bool()),
	skipIfBusy: opt(bool()),
	wakeSnooze: opt(bool()),
});

const TargetSelectorArgs = obj({
	id: opt(str({ min: 1, max: 120 })),
	all: opt(bool()),
	reason: opt(str({ max: 200 })),
});

const MutationResult = obj({
	schedule: ScheduleItem,
	rolledToTomorrow: bool(),
	now: EpochMs,
	timezone: str(),
});

const ListResult = obj({
	schedules: arr(ScheduleItem),
	now: EpochMs,
	timezone: str(),
	globalPause: GlobalPauseState,
});

const BatchResult = obj({
	affected: arr(ScheduleItem),
	now: EpochMs,
	timezone: str(),
});

const SessionSchedules = schedulePlugin.remote("session-schedules", {
	version: 2,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	ticks: {
		read: { gives: ["schedules", "runs", "globalPause", "list"] },
		manage: { gives: ["read", "create", "update", "pause", "resume", "cancel", "trigger"] },
	},
	state: {
		schedules: listOf(ScheduleItem),
		runs: listOf(ScheduleRun),
		globalPause: GlobalPauseState,
	},
	methods: {
		list: method(obj({ id: opt(str({ max: 120 })), includeHistory: opt(bool()) }), ListResult),
		create: method(CreateSessionScheduleArgs, MutationResult),
		update: method(UpdateScheduleArgs, MutationResult),
		pause: method(TargetSelectorArgs, BatchResult),
		resume: method(TargetSelectorArgs, BatchResult),
		cancel: method(TargetSelectorArgs, BatchResult),
		trigger: method(obj({ id: str({ min: 1, max: 120 }) }), MutationResult),
	},
});

const ActiveWakeups = schedulePlugin.remote("active-wakeups", {
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: {
		sessions: arr(WakeupSummaryRow),
		globalPause: GlobalPauseState,
		canPauseAll: bool(),
		revision: int(),
	},
	methods: {
		listAll: method(
			obj({
				workspace: opt(WorkspaceId),
				includeHistory: opt(bool()),
				targetKind: opt(TargetKind),
			}),
			ListResult,
		),
		runsOf: method(obj({ scheduleId: ScheduleId }), arr(ScheduleRun)),
		createWorkspaceJob: method(CreateWorkspaceJobArgs, MutationResult),
		updateById: method(UpdateScheduleArgs, MutationResult),
		pauseById: method(obj({ id: ScheduleId, reason: opt(str({ max: 200 })) }), BatchResult),
		resumeById: method(obj({ id: ScheduleId }), BatchResult),
		cancelById: method(obj({ id: ScheduleId, reason: opt(str({ max: 200 })) }), BatchResult),
		triggerById: method(obj({ id: ScheduleId }), MutationResult),
		setGlobalPause: method(
			obj({
				paused: bool(),
				resumeAt: opt(EpochMs),
				reason: opt(str({ max: 200 })),
			}),
			GlobalPauseState,
		),
	},
});

const NO_EPOCH = 0 as EpochMs;
const UNPAUSED: GlobalPauseState = { paused: false, pausedAt: NO_EPOCH, resumeAt: NO_EPOCH, reason: "" };

/** Minimal duration parser for stub test cases (`150ms`, `2s`, `10m`, etc.). */
function parseDelayMs(raw: string | undefined): number {
	const m = (raw ?? "10m").trim().match(/^(\d+)(ms|s|m|h)$/);
	if (!m) return 600_000;
	const n = Number(m[1]);
	const mult = m[2] === "ms" ? 1 : m[2] === "s" ? 1_000 : m[2] === "m" ? 60_000 : 3_600_000;
	return n * mult;
}

export default defineFacet((host) => {
	const items = new Map<ScheduleId, ScheduleItem>();
	const timers = new Map<ScheduleId, ReturnType<typeof setTimeout>>();
	const lastWakeSnooze = new Map<SessionId, EpochMs>();
	const lastFired = new Map<SessionId, EpochMs>();
	const listeners = new Set<() => void>();
	let seq = 0;
	let revision = 0;
	let globalPause: GlobalPauseState = UNPAUSED;

	const notify = () => {
		revision++;
		for (const fn of listeners) fn();
	};

	const clearTimer = (id: ScheduleId) => {
		const timer = timers.get(id);
		if (timer !== undefined) {
			clearTimeout(timer);
			timers.delete(id);
		}
	};

	const fireItem = (id: ScheduleId, manual: boolean) => {
		clearTimer(id);
		const item = items.get(id);
		if (!item || (!manual && item.status !== "active")) return;
		const now = epochNow();
		const updated: ScheduleItem = {
			...item,
			status: "completed",
			runCount: item.runCount + 1,
			lastRunAt: now,
			nextRunAt: NO_EPOCH,
			effectiveNextRunAt: NO_EPOCH,
			updatedAt: now,
		};
		items.set(id, updated);
		if (item.session !== null && item.deliverAs !== "nextTurn") {
			lastFired.set(item.session, now);
			if (item.wakeSnooze) lastWakeSnooze.set(item.session, now);
		}
		notify();
	};

	const armTimer = (item: ScheduleItem) => {
		clearTimer(item.id);
		if (item.status !== "active" || item.effectiveNextRunAt <= NO_EPOCH) return;
		const delay = Math.max(0, item.effectiveNextRunAt - Date.now());
		const timer = setTimeout(() => fireItem(item.id, false), delay);
		timer.unref();
		timers.set(item.id, timer);
	};

	const summarize = (): WakeupSummaryRow[] => {
		const map = new Map<SessionId, WakeupSummaryRow>();
		const ensure = (session: SessionId, workspace: WorkspaceId): WakeupSummaryRow => {
			let row = map.get(session);
			if (!row) {
				row = {
					session,
					sessionName: "",
					workspace,
					nextRunAt: NO_EPOCH,
					activeCount: 0,
					pausedCount: 0,
					nextScheduleId: null,
					nextShortId: "",
					nextLabel: "",
					nextKind: null,
					nextSpec: "",
					lastWakeSnoozeAt: lastWakeSnooze.get(session) ?? NO_EPOCH,
					lastFiredAt: lastFired.get(session) ?? NO_EPOCH,
				};
				map.set(session, row);
			}
			return row;
		};
		for (const item of items.values()) {
			if (item.session === null) continue;
			if (item.status !== "active" && item.status !== "paused") continue;
			const cur = ensure(item.session, item.workspace);
			if (item.status === "active") {
				const soonest = cur.nextRunAt === NO_EPOCH || item.effectiveNextRunAt < cur.nextRunAt;
				map.set(item.session, {
					...cur,
					activeCount: cur.activeCount + 1,
					...(soonest
						? {
								nextRunAt: item.effectiveNextRunAt,
								nextScheduleId: item.id,
								nextShortId: item.shortId,
								nextLabel: item.label,
								nextKind: item.kind,
								nextSpec: item.spec,
							}
						: {}),
				});
			} else {
				map.set(item.session, { ...cur, pausedCount: cur.pausedCount + 1 });
			}
		}
		for (const session of new Set([...lastWakeSnooze.keys(), ...lastFired.keys()])) {
			ensure(session, session as unknown as WorkspaceId);
		}
		return [...map.values()];
	};

	const resolveTarget = (session: SessionId | null, id: string): ScheduleItem => {
		const found =
			items.get(id as ScheduleId) ??
			[...items.values()].find(
				(i) => (session === null || i.session === session) && (i.shortId === id || i.label === id),
			);
		if (!found) throw new Error(`schedule not found: ${id}`);
		return found;
	};

	const makeEmptyList = <T>(rows: readonly T[]) => ({ rows: [...rows], moreBefore: false, moreAfter: false });

	host.serve(
		SessionSchedules,
		({ session }, _principal, _admitted, self) => {
			const schedulesState = self.writable(makeEmptyList([...items.values()].filter((i) => i.session === session)));
			const runsState = self.writable(makeEmptyList<ScheduleRun>([]));
			const pauseState = self.writable(globalPause);

			const sync = () => {
				schedulesState.set(makeEmptyList([...items.values()].filter((i) => i.session === session)));
				pauseState.set(globalPause);
			};
			listeners.add(sync);
			self.onLive(async (ctx) => {
				await new Promise<void>((resolve) => {
					ctx.abortSignal?.addEventListener("abort", () => resolve(), { once: true });
				});
				listeners.delete(sync);
			});

			return {
				schedules: () => self.derive([schedulesState], ([v]) => v),
				runs: () => self.derive([runsState], ([v]) => v),
				globalPause: () => self.derive([pauseState], ([v]) => v),
				list: async () => ({
					schedules: [...items.values()].filter((i) => i.session === session),
					now: epochNow(),
					timezone: "UTC",
					globalPause,
				}),
				create: async (args) => {
					const now = epochNow();
					const id = uuidv7() as ScheduleId;
					const delayMs = parseDelayMs(args.in ?? args.every);
					const nextRunAt = (now + delayMs) as EpochMs;
					const kind = args.in ? "in" : args.every ? "every" : args.at ? "at" : "cron";
					const spec = (args.in ?? args.every ?? args.at ?? args.cron ?? "10m").trim();
					const item: ScheduleItem = {
						id,
						shortId: `s${++seq}`,
						targetKind: "session",
						session,
						workspace: session as unknown as WorkspaceId,
						conversation: null,
						label: args.label ?? "",
						kind,
						spec,
						prompt: args.prompt,
						timezone: args.timezone ?? "UTC",
						intervalMs: kind === "every" ? delayMs : 0,
						jitterMs: 0,
						status: "active",
						statusReason: "",
						pausedByArchive: false,
						deliverAs: args.deliverAs ?? "followUp",
						cancelOnUserInput: args.cancelOnUserInput ?? false,
						skipIfBusy: args.skipIfBusy ?? false,
						wakeSnooze: args.wakeSnooze ?? (kind === "in" || kind === "at"),
						maxRuns: args.maxRuns ?? 1,
						untilAt: NO_EPOCH,
						runCount: 0,
						skippedCount: 0,
						createdAt: now,
						updatedAt: now,
						nextRunAt,
						effectiveNextRunAt: nextRunAt,
						lastRunAt: NO_EPOCH,
						pendingNextTurn: false,
						sessionNameTemplate: "",
						model: null,
						location: null,
					};
					items.set(id, item);
					armTimer(item);
					notify();
					return { schedule: item, rolledToTomorrow: false, now, timezone: "UTC" };
				},
				update: async (args) => {
					const existing = resolveTarget(session, args.id);
					const updated: ScheduleItem = {
						...existing,
						prompt: args.prompt ?? existing.prompt,
						label: args.label ?? existing.label,
						updatedAt: epochNow(),
					};
					items.set(existing.id, updated);
					notify();
					return { schedule: updated, rolledToTomorrow: false, now: epochNow(), timezone: "UTC" };
				},
				pause: async (args) => {
					const existing = resolveTarget(session, args.id!);
					clearTimer(existing.id);
					const updated: ScheduleItem = { ...existing, status: "paused", updatedAt: epochNow() };
					items.set(existing.id, updated);
					notify();
					return { affected: [updated], now: epochNow(), timezone: "UTC" };
				},
				resume: async (args) => {
					const existing = resolveTarget(session, args.id!);
					const updated: ScheduleItem = { ...existing, status: "active", updatedAt: epochNow() };
					items.set(existing.id, updated);
					armTimer(updated);
					notify();
					return { affected: [updated], now: epochNow(), timezone: "UTC" };
				},
				cancel: async (args) => {
					const existing = resolveTarget(session, args.id!);
					clearTimer(existing.id);
					const updated: ScheduleItem = {
						...existing,
						status: "cancelled",
						nextRunAt: NO_EPOCH,
						effectiveNextRunAt: NO_EPOCH,
						updatedAt: epochNow(),
					};
					items.set(existing.id, updated);
					notify();
					return { affected: [updated], now: epochNow(), timezone: "UTC" };
				},
				trigger: async ({ id }) => {
					const existing = resolveTarget(session, id);
					fireItem(existing.id, true);
					return { schedule: items.get(existing.id)!, rolledToTomorrow: false, now: epochNow(), timezone: "UTC" };
				},
			};
		},
		{ admit: () => constant(allow({ granted: ["read", "manage"] as const })) },
	);

	host.serve(
		ActiveWakeups,
		(_params, _principal, _admitted, self) => {
			const sessionsState = self.writable<WakeupSummaryRow[]>(summarize());
			const pauseState = self.writable<GlobalPauseState>(globalPause);
			const revState = self.writable(revision);

			const sync = () => {
				sessionsState.set(summarize());
				pauseState.set(globalPause);
				revState.set(revision);
			};
			listeners.add(sync);
			self.onLive(async (ctx) => {
				await new Promise<void>((resolve) => {
					ctx.abortSignal?.addEventListener("abort", () => resolve(), { once: true });
				});
				listeners.delete(sync);
			});

			return {
				sessions: self.derive([sessionsState], ([rows]) => rows),
				globalPause: self.derive([pauseState], ([state]) => state),
				canPauseAll: constant(true),
				revision: self.derive([revState], ([n]) => n),
				listAll: async () => ({ schedules: [...items.values()], now: epochNow(), timezone: "UTC", globalPause }),
				runsOf: async () => [],
				createWorkspaceJob: async () => {
					throw new Error("not used in stub");
				},
				updateById: async () => {
					throw new Error("not used in stub");
				},
				pauseById: async ({ id }) => {
					const existing = resolveTarget(null, id);
					clearTimer(existing.id);
					const updated: ScheduleItem = { ...existing, status: "paused", updatedAt: epochNow() };
					items.set(existing.id, updated);
					notify();
					return { affected: [updated], now: epochNow(), timezone: "UTC" };
				},
				resumeById: async ({ id }) => {
					const existing = resolveTarget(null, id);
					const updated: ScheduleItem = { ...existing, status: "active", updatedAt: epochNow() };
					items.set(existing.id, updated);
					armTimer(updated);
					notify();
					return { affected: [updated], now: epochNow(), timezone: "UTC" };
				},
				cancelById: async ({ id }) => {
					const existing = resolveTarget(null, id);
					clearTimer(existing.id);
					const updated: ScheduleItem = {
						...existing,
						status: "cancelled",
						nextRunAt: NO_EPOCH,
						effectiveNextRunAt: NO_EPOCH,
						updatedAt: epochNow(),
					};
					items.set(existing.id, updated);
					notify();
					return { affected: [updated], now: epochNow(), timezone: "UTC" };
				},
				triggerById: async ({ id }) => {
					const existing = resolveTarget(null, id);
					fireItem(existing.id, true);
					return { schedule: items.get(existing.id)!, rolledToTomorrow: false, now: epochNow(), timezone: "UTC" };
				},
				setGlobalPause: async ({ paused, resumeAt, reason }) => {
					globalPause = paused
						? { paused: true, pausedAt: epochNow(), resumeAt: resumeAt ?? NO_EPOCH, reason: reason ?? "" }
						: UNPAUSED;
					notify();
					return globalPause;
				},
			};
		},
		{ admit: () => constant(allow({})) },
	);
});
