// Filing a session: its marks, written one after another (`MyMarks` sets one a call). `Filed` goes first, so a write
// that stops halfway leaves the session in a list that shows it (see `groupOf` for a snooze with no time yet).
import type { Context, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { FailedBefore, Filed, FiledAt, Pinned, SnoozedUntil, WakeOnWakeup } from "./contract.ts";
import { filingOf, type SessionFacts } from "./grouping.ts";

/** The one call of `MyMarks` used here. */
export type SetMark = (
	args: {
		readonly workspace: WorkspaceId;
		readonly row: WorkspaceId;
		readonly mark: string;
		readonly value: boolean | number | string;
	},
	ctx: Context,
) => Promise<unknown>;

type Change = readonly [mark: { readonly name: string }, value: boolean | number | string];

async function write(
	set: SetMark,
	session: WorkspaceId,
	changes: readonly Change[],
	ctx: Context,
	stillValid?: (step: number) => boolean,
): Promise<void> {
	for (const [step, [mark, value]] of changes.entries()) {
		// Abort a delayed automatic return before it can overwrite a newly set snooze on the same session.
		if (stillValid !== undefined && !stillValid(step)) return;
		await set({ workspace: session, row: session, mark: mark.name, value }, ctx);
	}
}

export function snooze(
	set: SetMark,
	session: WorkspaceId,
	failed: boolean,
	until: number,
	ctx: Context,
	wakeOnWakeup = false,
) {
	// Write `FiledAt` before `WakeOnWakeup` so re-snoozing an already-snoozed session advances `FiledAt` past any
	// earlier firing before `WakeOnWakeup` turns on, and always write `WakeOnWakeup` so regular snoozes clear stale true.
	const changes: Change[] = [
		[FailedBefore, failed],
		[Filed, "snoozed"],
		[FiledAt, Date.now()],
		[WakeOnWakeup, wakeOnWakeup],
		[SnoozedUntil, until],
	];
	return write(set, session, changes, ctx);
}

/** Settles it; as in T3 Code, that ends its snooze and its pin. */
export function settle(set: SetMark, session: WorkspaceId, facts: SessionFacts, ctx: Context) {
	const changes: Change[] = [
		[Filed, "settled"],
		// Never before its newest message, whose time is another machine's clock.
		[FiledAt, Math.max(Date.now(), facts.touchedAt)],
		[SnoozedUntil, 0],
		...(filingOf(facts).wakeOnWakeup ? ([[WakeOnWakeup, false]] as const) : []),
		[Pinned, false],
	];
	return write(set, session, changes, ctx);
}

/** Back to the Inbox, standing at `at`; optional `stillValid` aborts stale automatic returns if the snooze changed. */
export function giveBack(
	set: SetMark,
	session: WorkspaceId,
	at: number,
	ctx: Context,
	options?: { readonly clearWakeOnWakeup?: boolean; readonly stillValid?: (step: number) => boolean },
) {
	const changes: Change[] = [
		[Filed, "returned"],
		[FiledAt, at],
		[SnoozedUntil, 0],
		...(options?.clearWakeOnWakeup ? ([[WakeOnWakeup, false]] as const) : []),
	];
	return write(set, session, changes, ctx, options?.stillValid);
}

export function pin(set: SetMark, session: WorkspaceId, pinned: boolean, ctx: Context) {
	return write(set, session, [[Pinned, pinned]], ctx);
}
