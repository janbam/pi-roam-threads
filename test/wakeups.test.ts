// Pure unit tests for Threads' compact wakeup countdown formatting, adaptive tick cadence,
// actual-firing wakeup return logic (T2), and guarded automatic returns (T1).

import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type EpochMs, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Filed, FiledAt, SnoozedUntil, WakeOnWakeup } from "../contract.ts";
import { giveBack, type SetMark, snooze } from "../filing.ts";
import { type SessionFacts, snoozeKeyOf, wakeupReturnAt } from "../grouping.ts";
import { formatCompactWakeup, wakeupTickMs } from "../use-wakeups.ts";

it("formats compact sidebar wakeup countdowns across seconds, minutes, hours, days, and due", () => {
	const now = 1_700_000_000_000;
	assert.equal(formatCompactWakeup(now - 100, now, "due"), "due");
	assert.equal(formatCompactWakeup(now + 42_000, now, "due"), "42s");
	assert.equal(formatCompactWakeup(now + 4 * 60_000, now, "due"), "4m");
	assert.equal(formatCompactWakeup(now + 80 * 60_000, now, "due"), "1h 20m");
	assert.equal(formatCompactWakeup(now + 2 * 3_600_000, now, "due"), "2h");
	assert.equal(formatCompactWakeup(now + 26 * 3_600_000, now, "due"), "1d 2h");
});

it("selects adaptive local tick cadences so badges do not hammer renders", () => {
	const now = 1_700_000_000_000;
	assert.equal(wakeupTickMs(now + 30_000, now), 1_000);
	assert.equal(wakeupTickMs(now + 10 * 60_000, now), 15_000);
	assert.equal(wakeupTickMs(now + 5 * 3_600_000, now), 60_000);
});

it("distinguishes wakeOnWakeup snoozes (wakes on any actual firing) from regular snoozes (wakeSnooze only)", () => {
	const makeFacts = (wakeOnWakeup: boolean): SessionFacts => ({
		touchedAt: 100 as EpochMs,
		attention: "none",
		marks: {
			[Filed.name]: "snoozed",
			[FiledAt.name]: 1_000,
			[SnoozedUntil.name]: 9_999_999,
			...(wakeOnWakeup ? { [WakeOnWakeup.name]: true } : {}),
		},
	});

	// Non-wakeSnooze firing wakes an "Until next wakeup" snooze, but not a regular snooze.
	assert.equal(wakeupReturnAt(makeFacts(true), { lastWakeSnoozeAt: 0, lastFiredAt: 2_000 }), 2_000);
	assert.equal(wakeupReturnAt(makeFacts(false), { lastWakeSnoozeAt: 0, lastFiredAt: 2_000 }), undefined);

	// Firing older than the snooze never wakes it.
	assert.equal(wakeupReturnAt(makeFacts(true), { lastWakeSnoozeAt: 500, lastFiredAt: 900 }), undefined);

	// Regular snooze still wakes on a wakeSnooze: true firing after FiledAt.
	assert.equal(wakeupReturnAt(makeFacts(false), { lastWakeSnoozeAt: 2_500, lastFiredAt: 2_500 }), 2_500);
});

it("aborts a stale giveBack write before it can overwrite a newly created snooze", async () => {
	const written: Array<{ readonly mark: string; readonly value: unknown }> = [];
	let stillValid = true;
	const set: SetMark = async ({ mark, value }) => {
		written.push({ mark, value });
		// Simulate a new snooze replacing the old snooze right after the first mark write begins.
		stillValid = false;
	};
	await giveBack(set, "ws-1" as WorkspaceId, 5_000, context, {
		clearWakeOnWakeup: true,
		stillValid: () => stillValid,
	});
	assert.equal(written.length, 1);

	// And when already stale before the first write, zero marks are written.
	written.length = 0;
	await giveBack(set, "ws-1" as WorkspaceId, 5_000, context, { stillValid: () => false });
	assert.equal(written.length, 0);

	// snoozeKeyOf changes whenever FiledAt, SnoozedUntil, or WakeOnWakeup changes.
	const k1 = snoozeKeyOf({
		row: "ws-1" as WorkspaceId,
		marks: { [Filed.name]: "snoozed", [FiledAt.name]: 1000, [SnoozedUntil.name]: 5000 },
	});
	const k2 = snoozeKeyOf({
		row: "ws-1" as WorkspaceId,
		marks: { [Filed.name]: "snoozed", [FiledAt.name]: 2000, [SnoozedUntil.name]: 5000 },
	});
	assert.notEqual(k1, k2);
});

it("writes FiledAt before WakeOnWakeup in snooze() and clears WakeOnWakeup on regular snoozes", async () => {
	const order: Array<{ readonly mark: string; readonly value: unknown }> = [];
	const set: SetMark = async ({ mark, value }) => {
		order.push({ mark, value });
	};

	await snooze(set, "ws-1" as WorkspaceId, false, 9_999_999, context, true);
	const filedAtIdx = order.findIndex((m) => m.mark === FiledAt.name);
	const wakeIdx = order.findIndex((m) => m.mark === WakeOnWakeup.name);
	const untilIdx = order.findIndex((m) => m.mark === SnoozedUntil.name);
	assert.ok(filedAtIdx >= 0 && wakeIdx > filedAtIdx && untilIdx > wakeIdx);
	assert.equal(order[wakeIdx]?.value, true);

	order.length = 0;
	await snooze(set, "ws-1" as WorkspaceId, false, 5_000, context, false);
	const cleared = order.find((m) => m.mark === WakeOnWakeup.name);
	assert.deepEqual(cleared, { mark: WakeOnWakeup.name, value: false });
});
