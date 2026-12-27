// Pure unit tests for Threads' compact wakeup countdown formatting and adaptive tick cadence.

import assert from "node:assert/strict";
import { it } from "node:test";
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
