// Browser tests of Threads' `janbam.schedule` integration using a self-contained in-repo stub plugin:
// Line-2 wakeup countdown indicator, popover actions, actual-firing "Until next wakeup" snooze,
// single-path automatic returns without duplicate overwrite races, and `wakeSnooze: true` auto-return.
// roam-test: server test/schedule-stub-server.ts

import assert from "node:assert/strict";
import { it } from "node:test";
import { type EpochMs, MyMarks, type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type ComponentPage, componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { componentOf, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { type RailModel, RailRowView } from "@earendil-works/pi-roam/v1/web/coding";
import { waitFor } from "@testing-library/dom";
import { useEffect, useRef } from "react";
import { Filed, FiledAt, SnoozedUntil } from "../contract.ts";
import { useMarksForMenus } from "../marks-held.ts";
import { INDEFINITE } from "../presets.ts";
import { SessionSchedules } from "../schedule-contract.ts";
import { Threads } from "../threads.tsx";

type ArmArgs = {
	readonly in: string;
	readonly label: string;
	readonly prompt: string;
	readonly wakeSnooze?: boolean;
};

const NO_READ = [] as const;

/** Arms one schedule on `session` through the browser client's own `SessionSchedules` hold. */
function Arm({ session, args }: { readonly session: SessionId; readonly args: ArmArgs }) {
	const hold = useHeld(SessionSchedules, { session }, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { run } = useAction(held);
	const sent = useRef(false);
	useEffect(() => {
		const manage = held?.can.manage;
		if (manage === undefined || sent.current) return;
		sent.current = true;
		void run((ctx) => manage.create(args, ctx));
	}, [held, run, args]);
	return null;
}

function Rail({
	model,
	arm,
}: {
	readonly model: RailModel;
	readonly arm?: { readonly session: SessionId; readonly args: ArmArgs } | undefined;
}) {
	useMarksForMenus();
	return (
		<>
			{arm === undefined ? null : <Arm args={arm.args} key={arm.args.label} session={arm.session} />}
			<Threads model={model} />
		</>
	);
}

async function setup(
	armFor?: (sessions: { readonly active: SessionId; readonly asleep: SessionId }) => {
		readonly session: SessionId;
		readonly args: ArmArgs;
	},
) {
	const page = await componentPage({
		as: "owner",
		builtIns: ["things", "transcript", "mentions", "preferences", "coding", "commands", "environments"],
		components: [componentOf(RailRowView, ({ row }) => <span data-row="">{row.name}</span>, { replaces: true })],
	});
	const by = { kind: "person", person: page.person } as const;
	const makeSession = (name: string) =>
		page.things.makeWorkspace({ workspace: page.pi, kind: SessionWorkspace.name, name, input: {}, by });
	const active = await makeSession("Armed");
	const asleep = await makeSession("Snoozed");
	await page.things.setFacts({ row: active, kind: SessionWorkspace.name, touchedAt: 500 as EpochMs });
	await page.things.setFacts({ row: asleep, kind: SessionWorkspace.name, touchedAt: 500 as EpochMs });
	for (const [mark, value] of [
		[Filed.name, "snoozed"],
		[FiledAt.name, 1000],
		[SnoozedUntil.name, INDEFINITE],
	] as const) {
		await page.things.setMark({ person: page.person, workspace: asleep, row: asleep, mark, value });
	}
	const source = { useName: () => ({ kind: "ready", value: "Root" }) };
	const arm = armFor?.({ active: sessionOf(active), asleep: sessionOf(asleep) });
	page.render(<Rail arm={arm} model={{ root: page.pi, source } as unknown as RailModel} />);
	await page.loaded();
	return { page, active, asleep };
}

function marksSet(page: ComponentPage) {
	return page.calls.log.flatMap(({ contract, method, args }) =>
		contract === MyMarks.name && method === "set"
			? [args[0] as { readonly row: string; readonly mark: string; readonly value: unknown }]
			: [],
	);
}

it("shows the Line-2 wakeup countdown, manages it from the popover, and offers Until next wakeup in Snooze", async () => {
	const { page, active } = await setup(({ active: session }) => ({
		session,
		args: { in: "10m", label: "ci-poll", prompt: "Check CI logs." },
	}));

	const badge = () =>
		document.querySelector(`[data-threads-row="${active}"] [data-threads-wakeup]`) as HTMLElement | null;
	await waitFor(() => {
		const el = badge();
		assert.ok(el !== null, "wakeup badge should appear on the armed session");
		assert.equal(el.getAttribute("data-wakeup-state"), "active");
		assert.match(el.textContent ?? "", /\d+[ms]/);
	});

	// Snooze menu offers "Until next wakeup" right at the top.
	await page.user.hover(document.querySelector(`[data-threads-row="${active}"]`)!);
	const snoozeBtn = document.querySelector(
		`[data-threads-row="${active}"] button[aria-label^="Snooze"]`,
	) as HTMLElement;
	await page.user.click(snoozeBtn);
	await page.screen.findByText("Until next wakeup");
	await page.user.keyboard("{Escape}");

	// Clicking the wakeup badge opens its quick-action popover to pause, resume, and cancel.
	await page.user.click(badge()!);
	await page.screen.findByText("Check CI logs.");
	await page.user.click(await page.screen.findByRole("button", { name: "Pause" }));
	await waitFor(() => assert.equal(badge()?.getAttribute("data-wakeup-state"), "paused"));

	await page.user.click(await page.screen.findByRole("button", { name: "Resume" }));
	await waitFor(() => assert.equal(badge()?.getAttribute("data-wakeup-state"), "active"));
	await page.screen.findByRole("button", { name: "Pause" });
	await page.loaded();

	await page.user.click(await page.screen.findByRole("button", { name: "Cancel" }));
	await waitFor(() => assert.ok(badge() === null));

	// Re-arming the same session after cancelling inside the popover must NOT spontaneously re-open the popover.
	const source = { useName: () => ({ kind: "ready", value: "Root" }) };
	page.render(
		<Rail
			arm={{
				session: sessionOf(active),
				args: { in: "15m", label: "second-arm", prompt: "Follow-up check." },
			}}
			model={{ root: page.pi, source } as unknown as RailModel}
		/>,
	);
	await waitFor(() => assert.ok(badge() !== null));
	await page.loaded();
	assert.ok(document.querySelector("[data-threads-wakeup-popup][data-open]") === null);
});

it("keeps 'Until next wakeup' snoozed when paused past the predicted time and wakes it on actual firing", async () => {
	// Arm a wakeup with wakeSnooze: false so only the explicit "Until next wakeup" snooze can wake on firing.
	const { page, active } = await setup(({ active: session }) => ({
		session,
		args: { in: "1500ms", label: "actual-fire", prompt: "Check release.", wakeSnooze: false },
	}));

	const badge = () =>
		document.querySelector(`[data-threads-row="${active}"] [data-threads-wakeup]`) as HTMLElement | null;
	await waitFor(() => assert.equal(badge()?.getAttribute("data-wakeup-state"), "active"));

	// Pause it right after snoozing "Until next wakeup" so it passes the old 400ms mark without firing.
	await page.user.hover(document.querySelector(`[data-threads-row="${active}"]`)!);
	const snoozeBtn = document.querySelector(
		`[data-threads-row="${active}"] button[aria-label^="Snooze"]`,
	) as HTMLElement;
	await page.user.click(snoozeBtn);
	await page.user.click(await page.screen.findByText("Until next wakeup"));

	// Wait until the snooze finishes moving the row out of Inbox so the Snoozed fold header does not shift mid-click.
	await waitFor(() =>
		assert.ok(document.querySelector(`[data-threads-group="inbox"] [data-threads-row="${active}"]`) === null),
	);
	await page.loaded();

	// Open the Snoozed fold and wait until the snooze write finishes placing the row inside Snoozed.
	const snoozedHeader = () =>
		document.querySelector('[data-threads-group="snoozed"] > [aria-expanded]') as HTMLElement | null;
	await waitFor(() => assert.ok(snoozedHeader() !== null));
	if (snoozedHeader()?.getAttribute("aria-expanded") === "false") {
		await page.user.click(snoozedHeader()!);
	}
	const snoozedBadge = () =>
		document.querySelector(
			`[data-threads-group="snoozed"] [data-threads-row="${active}"] [data-threads-wakeup]`,
		) as HTMLElement | null;
	await waitFor(() => assert.ok(snoozedBadge() !== null));
	await page.loaded();

	await page.user.click(snoozedBadge()!);
	await page.user.click(await page.screen.findByRole("button", { name: "Pause" }));
	await waitFor(() => assert.equal(snoozedBadge()?.getAttribute("data-wakeup-state"), "paused"));

	// Wait past the original 1500ms predicted time: the thread MUST stay snoozed because nothing fired.
	await new Promise((r) => setTimeout(r, 1700));
	await page.loaded();
	assert.ok(
		document.querySelector(`[data-threads-group="snoozed"] [data-threads-row="${active}"]`) !== null,
		"paused schedule must not spuriously return an 'Until next wakeup' snooze",
	);

	// Now fire it: the actual firing immediately returns the thread to the Inbox.
	await page.user.click(await page.screen.findByRole("button", { name: "Fire now" }));
	await waitFor(() => {
		const returned = marksSet(page).filter(
			(m) => m.row === active && m.mark === Filed.name && m.value === "returned",
		);
		assert.equal(returned.length, 1);
	});
});

it("wakes a snoozed session back to the Inbox once when a wakeSnooze schedule fires", async () => {
	const { page, asleep } = await setup(({ asleep: session }) => ({
		session,
		args: { in: "150ms", label: "wake-me", prompt: "Wake the snoozed thread.", wakeSnooze: true },
	}));

	await waitFor(() => {
		const returned = marksSet(page).filter(
			(m) => m.row === asleep && m.mark === Filed.name && m.value === "returned",
		);
		assert.equal(returned.length, 1);
	});
});
