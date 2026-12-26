// Where New starts in a browser: the person's last session, not a newer one made by an agent.

import assert from "node:assert/strict";
import { it } from "node:test";
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { componentOf, type Target, useSelection, ViewHostProvider } from "@earendil-works/pi-roam/v1/web";
import { type RailModel, RailRowView } from "@earendil-works/pi-roam/v1/web/coding";
import { MadeSessions } from "../contract.ts";
import { ThreadsRail } from "../rail.tsx";
import { SCREEN } from "../threads.tsx";
import { projectFolder } from "./threads-world.node.ts";

/** Exposes the head of the same live list the rail reads, so a press follows the push. */
function LatestSession({ root }: { readonly root: WorkspaceId }) {
	const made = useSelection(MadeSessions, { workspace: root, ...SCREEN });
	return <output data-latest-session="">{made.kind === "ready" ? made.rows[0]?.row : undefined}</output>;
}

/** A real coding tree; the rail's calling view supplies only its name and make-offer hooks. */
async function open() {
	const page = await componentPage({
		as: "owner",
		builtIns: ["things", "transcript", "mentions", "preferences", "coding", "commands", "environments"],
		components: [componentOf(RailRowView, ({ row }) => <span>{row.name}</span>, { replaces: true })],
	});
	const by = { kind: "person", person: page.person } as const;
	const folder = await projectFolder();
	const project = (name: string) =>
		page.things.makeWorkspace({ workspace: page.pi, name, kind: Project.name, input: { folder }, by });
	const session = (
		workspace: WorkspaceId,
		name: string,
		madeBy: typeof by | { kind: "agent"; session: ReturnType<typeof sessionOf> } = by,
	) => page.things.makeWorkspace({ workspace, name, kind: SessionWorkspace.name, input: {}, by: madeBy });
	const shop = await project("Shop");
	const mine = await session(shop, "Mine");
	const opened: unknown[] = [];
	const host = { open: (_target: Target, to?: unknown) => void opened.push(to) };
	const draw = (takes: readonly WorkspaceId[]) => {
		const model = {
			root: page.pi,
			sections: [],
			offersAny: () => true,
			source: {
				useName: () => ({ kind: "ready", value: "Root" }),
				useFacts: (place: WorkspaceId | undefined) =>
					place === undefined
						? { kind: "loading" }
						: { kind: "ready", value: { makes: takes.includes(place) ? [SessionWorkspace.name] : [] } },
			},
		} as unknown as RailModel;
		page.render(
			<ViewHostProvider value={host}>
				<LatestSession root={page.pi} />
				<ThreadsRail model={model} />
			</ViewHostProvider>,
		);
	};
	const startsAt = async (place: WorkspaceId) => {
		await page.loaded();
		opened.length = 0;
		await page.user.click(page.screen.getByRole("button", { name: "New" }));
		assert.deepEqual(opened, [{ kind: "piece", piece: ["~new", place] }]);
	};
	return { page, shop, mine, project, session, draw, startsAt };
}

it("starts in the project of the session the person made last, past an agent's newer one", async () => {
	const { page, shop, mine, project, session, draw, startsAt } = await open();
	const billing = await project("Billing");
	await session(billing, "An agent's", { kind: "agent", session: sessionOf(mine) });
	draw([page.pi, shop, billing]);
	await startsAt(shop);
});

it("starts without a project once they made a session with none", async () => {
	const { page, shop, session, draw, startsAt } = await open();
	draw([page.pi, shop]);
	await startsAt(shop);
	const loose = await session(page.pi, "Loose");
	await page.screen.findByText(loose, { selector: "[data-latest-session]" });
	await startsAt(page.pi);
});

it("starts at the root once that project takes no session from them", async () => {
	const { page, shop, draw, startsAt } = await open();
	draw([page.pi, shop]);
	await startsAt(shop);
	draw([page.pi]);
	await startsAt(page.pi);
});
