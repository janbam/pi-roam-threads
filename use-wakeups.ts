// Single rail-wide hold on `janbam.schedule`'s `ActiveWakeups`: maps sessions to their next scheduled wakeup
// with structurally stable row references (preserving `SessionRow` memo), and degrades silently to empty when
// `janbam.schedule` is off.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMemo, useRef } from "react";
import { ActiveWakeups, type WakeupSummaryRow } from "./schedule-contract.ts";

const READ = ["sessions", "globalPause"] as const;
const EMPTY: ReadonlyMap<SessionId, WakeupSummaryRow> = new Map();

/** Server-wide wakeup summary held once at the Threads rail root (zero per-row holds). */
export type Wakeups = {
	readonly bySession: ReadonlyMap<SessionId, WakeupSummaryRow>;
	readonly globalPaused: boolean;
};

function sameSummary(a: WakeupSummaryRow, b: WakeupSummaryRow): boolean {
	return (
		a.activeCount === b.activeCount &&
		a.pausedCount === b.pausedCount &&
		a.nextRunAt === b.nextRunAt &&
		a.nextLabel === b.nextLabel &&
		a.nextShortId === b.nextShortId &&
		a.lastWakeSnoozeAt === b.lastWakeSnoozeAt &&
		a.lastFiredAt === b.lastFiredAt
	);
}

/** Holds `ActiveWakeups` once for the sidebar; returns an empty map when `janbam.schedule` is unavailable. */
export function useWakeups(): Wakeups {
	const hold = useHeld(ActiveWakeups, {}, READ);
	const sessions = hold.kind === "ready" ? hold.held.data.sessions : undefined;
	const globalPaused = hold.kind === "ready" ? hold.held.data.globalPause.paused : false;
	const prevRef = useRef<ReadonlyMap<SessionId, WakeupSummaryRow>>(EMPTY);

	return useMemo(() => {
		if (sessions === undefined || sessions.length === 0) {
			prevRef.current = EMPTY;
			return { bySession: EMPTY, globalPaused };
		}
		const prev = prevRef.current;
		const next = new Map<SessionId, WakeupSummaryRow>();
		for (const row of sessions) {
			const prior = prev.get(row.session);
			next.set(row.session, prior !== undefined && sameSummary(prior, row) ? prior : row);
		}
		prevRef.current = next;
		return { bySession: next, globalPaused };
	}, [sessions, globalPaused]);
}

/** Next active wakeup timestamp for a session (`undefined` when paused, globally paused, or unarmed). */
export function nextWakeupAtOf(summary: WakeupSummaryRow | undefined, globalPaused: boolean): number | undefined {
	return summary !== undefined && !globalPaused && summary.activeCount > 0 && summary.nextRunAt > 0
		? summary.nextRunAt
		: undefined;
}

/** Compact countdown text for the sidebar row badge (`42s`, `4m`, `1h 20m`, `2d`, or `dueLabel`). */
export function formatCompactWakeup(targetMs: number, nowMs: number, dueLabel: string): string {
	const diff = targetMs - nowMs;
	if (diff <= 0) return dueLabel;
	const sec = Math.ceil(diff / 1000);
	if (sec < 60) return `${sec}s`;
	const min = Math.floor(sec / 60);
	if (min < 60) return `${min}m`;
	const hr = Math.floor(min / 60);
	const remMin = min % 60;
	if (hr < 24) return remMin > 0 ? `${hr}h ${remMin}m` : `${hr}h`;
	const day = Math.floor(hr / 24);
	const remHr = hr % 24;
	return remHr > 0 ? `${day}d ${remHr}h` : `${day}d`;
}

/** Adaptive local tick interval (ms) so badges stay live without hammering React renders. */
export function wakeupTickMs(targetMs: number, nowMs: number): number {
	const diff = targetMs - nowMs;
	if (diff <= 60_000) return 1_000;
	if (diff <= 3_600_000) return 15_000;
	return 60_000;
}
