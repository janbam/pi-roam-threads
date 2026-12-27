// Exact zero-dependency v1 wire contract definitions for `janbam.schedule`'s `ActiveWakeups` and `SessionSchedules`.
// Kept in sync with `janbam.schedule/contract.ts` so Chord's contract fingerprint matches byte-for-byte while
// `pi-roam-threads` stays portable across git/npm/folder installs without a `file:` runtime dependency.

import {
	arr,
	type Brand,
	bool,
	EpochMs,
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
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { LocationChoice } from "@earendil-works/pi-roam/v1/sessions";

const schedulePlugin = plugin("janbam.schedule");

/** Branded unique ID for a stored schedule record (`uuidv7`). */
export type ScheduleId = Brand<string, "janbam.schedule.schedule">;
export const ScheduleId = str<ScheduleId>();

/** Branded unique ID for a stored schedule run record (`uuidv7`). */
export type ScheduleRunId = Brand<string, "janbam.schedule.run">;
export const ScheduleRunId = str<ScheduleRunId>();

export const ScheduleKind = oneOf("in", "at", "every", "cron");
export type ScheduleKind = Static<typeof ScheduleKind>;

export const ScheduleStatus = oneOf("active", "paused", "completed", "cancelled", "expired");
export type ScheduleStatus = Static<typeof ScheduleStatus>;

export const DeliveryMode = oneOf("followUp", "steer", "nextTurn");
export type DeliveryMode = Static<typeof DeliveryMode>;

export const TargetKind = oneOf("session", "workspace");
export type TargetKind = Static<typeof TargetKind>;

export const RunOutcome = oneOf(
	"delivered",
	"queued_next_turn",
	"skipped_busy",
	"skipped_offline",
	"spawned",
	"failed",
	"manual",
);
export type RunOutcome = Static<typeof RunOutcome>;

export const ScheduleItem = obj({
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
export type ScheduleItem = Static<typeof ScheduleItem>;

export const ScheduleRun = obj({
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
export type ScheduleRun = Static<typeof ScheduleRun>;

export const GlobalPauseState = obj({
	paused: bool(),
	pausedAt: EpochMs,
	resumeAt: EpochMs,
	reason: str(),
});
export type GlobalPauseState = Static<typeof GlobalPauseState>;

export const WakeupSummaryRow = obj({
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
export type WakeupSummaryRow = Static<typeof WakeupSummaryRow>;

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

/** Per-session schedules remote served by `janbam.schedule`. */
export const SessionSchedules = schedulePlugin.remote("session-schedules", {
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

/** Pi-wide live wakeup summary served by `janbam.schedule`. */
export const ActiveWakeups = schedulePlugin.remote("active-wakeups", {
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
