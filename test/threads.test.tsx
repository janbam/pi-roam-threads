// Browser tests of the Threads groups, using real requests, facts and persisted marks.
import assert from "node:assert/strict";
import { it } from "node:test";
import { type EpochMs, epochNow, MyMarks, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type ComponentPage, componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import { type RailModel, RailRowView } from "@earendil-works/pi-roam/v1/web/coding";
import { waitFor } from "@testing-library/dom";
import { Filed, FiledAt, SnoozedUntil } from "../contract.ts";
import { useMarksForMenus } from "../marks-held.ts";
import { INDEFINITE } from "../presets.ts";
import { Threads } from "../threads.tsx";
import { ask, endWait, projectFolder } from "./threads-world.node.ts";

/** The initial marks as the signed-in person would write them. */
async function file(page: ComponentPage, row: WorkspaceId, state: "snoozed" | "settled", at: EpochMs) {
	for (const [mark, value] of [
		[Filed.name, state],
		[FiledAt.name, at],
		[SnoozedUntil.name, state === "snoozed" ? INDEFINITE : 0],
	] as const)
		await page.things.setMark({ person: page.person, workspace: row, row, mark, value });
}

/** A real set of working, snoozed and settled sessions below the rail root. */
async function threadsWith() {
	const page = await componentPage({
		as: "owner",
		builtIns: ["things", "transcript", "mentions", "preferences", "coding", "commands", "environments"],
		components: [componentOf(RailRowView, ({ row }) => <span data-row="">{row.name}</span>, { replaces: true })],
	});
	const by = { kind: "person", person: page.person } as const;
	const session = (name: string, workspace = page.pi) =>
		page.things.makeWorkspace({ workspace, kind: SessionWorkspace.name, name, input: {}, by });
	const busy = await session("Busy");
	const asleep = await session("Asleep");
	const done = await session("Done");
	const project = await page.things.makeWorkspace({
		workspace: page.pi,
		kind: Project.name,
		name: "😡 Wrath",
		input: { folder: await projectFolder() },
		by,
	});
	const inProject = await session("In a project", project);
	for (const [row, touchedAt] of [
		[busy, 500],
		[inProject, 400],
	] as const)
		await page.things.setFacts({
			row,
			kind: SessionWorkspace.name,
			attention: "working",
			touchedAt: touchedAt as EpochMs,
		});
	for (const [row, state] of [
		[asleep, "snoozed"],
		[done, "settled"],
	] as const) {
		await page.things.setFacts({ row, kind: SessionWorkspace.name, touchedAt: 500 as EpochMs });
		await file(page, row, state, 1000 as EpochMs);
	}
	const source = {
		useName: (place: WorkspaceId) => ({ kind: "ready", value: place === project ? "😡 Wrath" : "Root" }),
	};
	page.render(<Rail model={{ root: page.pi, source } as unknown as RailModel} />);
	await page.loaded();
	assert.ok(document.querySelector("[data-row]") !== null);
	return { page, busy, asleep, inProject };
}

/** The groups with the marks held for their buttons, as the rail holds them. */
function Rail({ model }: { readonly model: RailModel }) {
	useMarksForMenus();
	return <Threads model={model} />;
}

/** The marks the browser has actually written, in order. */
function marksSet(page: ComponentPage) {
	return page.calls.log.flatMap(({ contract, method, args }) =>
		contract === MyMarks.name && method === "set"
			? [args[0] as { readonly row: string; readonly mark: string; readonly value: unknown }]
			: [],
	);
}

const namesIn = (group: string) =>
	[...document.querySelectorAll(`[data-threads-group="${group}"] [data-row]`)].map((row) => row.textContent);

it("moves a working session that asks something to the Inbox, and leaves the snoozed one asleep", async () => {
	const { page, busy } = await threadsWith();
	await ask(busy, page.person);
	await waitFor(() => assert.deepEqual(namesIn("inbox"), ["Busy"]));
	assert.deepEqual(namesIn("working"), ["In a project"]);
	assert.ok(document.querySelector('[data-threads-group="snoozed"]') !== null);
});

it("shows the Inbox without a fold, and Working above it and the other groups below", async () => {
	await threadsWith();
	await waitFor(() => assert.deepEqual(namesIn("working"), ["Busy", "In a project"]));
	const folds = [...document.querySelectorAll("[data-threads-group]:has(> [aria-expanded])")];
	assert.deepEqual(
		folds.map((group) => group.getAttribute("data-threads-group")),
		["working", "snoozed", "settled", "archived"],
	);
	const [working, ...bottom] = folds;
	assert.equal(new Set(bottom.map((group) => group.parentElement)).size, 1);
	const inbox = document.querySelector('[data-threads-group="inbox"]');
	assert.equal(inbox?.getAttribute("aria-label"), "Inbox");
	assert.ok(working.compareDocumentPosition(inbox as Element) & Node.DOCUMENT_POSITION_FOLLOWING);
	assert.notEqual(inbox?.parentElement, bottom[0]?.parentElement);
});

it("counts the settled sessions while their group is folded", async () => {
	await threadsWith();
	const header = () => document.querySelector('[data-threads-group="settled"] > [aria-expanded]');
	await waitFor(() => assert.equal(header()?.textContent, "Settled1"));
	assert.equal(header()?.getAttribute("aria-expanded"), "false");
	assert.deepEqual(namesIn("settled"), []);
});

it("wakes a snoozed session that asks something, and stores its return once", async () => {
	const { page, asleep } = await threadsWith();
	await ask(asleep, page.person);
	await waitFor(() => assert.deepEqual(namesIn("inbox"), ["Asleep"]));
	assert.deepEqual(namesIn("working"), ["Busy", "In a project"]);
	await waitFor(() => assert.equal(marksSet(page).length, 3));
	assert.deepEqual(
		marksSet(page).map(({ row, mark }) => [row, mark]),
		[Filed, FiledAt, SnoozedUntil].map(({ name }) => [asleep, name]),
	);
	assert.equal(marksSet(page)[0]?.value, "returned");
	assert.equal(marksSet(page)[2]?.value, 0);
});

it("stores a second snooze's return too when both would have ended at the same time", async () => {
	const { page, asleep } = await threadsWith();
	const fail = () =>
		page.things.setFacts({ row: asleep, kind: SessionWorkspace.name, attention: "failed", touchedAt: epochNow() });
	await fail();
	await waitFor(() => assert.equal(marksSet(page).length, 3));
	await page.loaded();
	// The first return is persisted; refile the same session and let another failure wake it.
	await page.things.setFacts({ row: asleep, kind: SessionWorkspace.name, attention: "none" });
	await file(page, asleep, "snoozed", epochNow());
	await waitFor(() => assert.ok(document.querySelector('[data-threads-group="snoozed"]') !== null));
	await fail();
	await waitFor(() => assert.equal(marksSet(page).length, 6));
	assert.deepEqual([marksSet(page)[3]?.row, marksSet(page)[3]?.value], [asleep, "returned"]);
});

it("wakes a snoozed session whose agent's wait is over, standing where that was", async () => {
	const { page, asleep } = await threadsWith();
	const endedAt = await endWait(asleep, page.person, page.name);
	await waitFor(() => assert.equal(marksSet(page).length, 3));
	assert.deepEqual(
		marksSet(page).map(({ row, mark, value }) => [row, mark, value]),
		[
			[asleep, Filed.name, "returned"],
			[asleep, FiledAt.name, endedAt],
			[asleep, SnoozedUntil.name, 0],
		],
	);
});

it("settles from the row's button, which a working session doesn't have", async () => {
	const { page, busy, asleep } = await threadsWith();
	await ask(asleep, page.person);
	await waitFor(() => assert.equal(marksSet(page).length, 3));
	const button = (session: string, name: RegExp) =>
		[...document.querySelectorAll(`[data-threads-row="${session}"] button`)].find((each) =>
			name.test(each.getAttribute("aria-label") ?? ""),
		) as HTMLElement | undefined;
	assert.equal(button(busy, /^Settle/), undefined);
	assert.ok(button(busy, /^Snooze/) !== undefined);
	await page.user.hover(document.querySelector(`[data-threads-row="${asleep}"]`)!);
	await page.user.click(button(asleep, /^Settle/)!);
	await waitFor(() => assert.deepEqual([marksSet(page)[3]?.row, marksSet(page)[3]?.value], [asleep, "settled"]));
});

it("shows a project's emoji once, in place of its letters", async () => {
	const { inProject } = await threadsWith();
	const about = () => document.querySelector(`[data-threads-row="${inProject}"]`)?.lastElementChild;
	await waitFor(() => assert.equal(about()?.textContent, "😡Wrath"));
});
