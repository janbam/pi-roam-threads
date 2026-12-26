// Server actions used to arrange the real world behind the Threads rail.

import {
	BACKGROUND_CONTEXT as context,
	type PersonId,
	Question,
	sessionOf,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { caseServer, within } from "@earendil-works/pi-roam/v1/testing";
import { SessionWaits } from "../contract.ts";

/** A valid folder for a case's coding projects, not the user's real home. */
export async function projectFolder(): Promise<string> {
	return caseServer().home;
}

/** Raises a question for the person, from the session whose row should move. */
export async function ask(workspace: WorkspaceId, person: PersonId): Promise<void> {
	await caseServer().host.root(async (ctx) => {
		await raiseAsServer(
			await ctx.get(Things, {}),
			Question,
			{
				workspace,
				by: { kind: "agent", session: sessionOf(workspace) },
				to: [person],
				why: "",
				input: { question: "Which one?" },
				lasts: 60_000,
			},
			ctx,
		);
	}, context);
}

/** The worker completes its wait; return the time it reported, not the page's clock. */
export async function endWait(workspace: WorkspaceId, person: PersonId, name: string): Promise<number> {
	const session = sessionOf(workspace);
	const { host } = caseServer();
	await host.root(async (ctx) => (await ctx.get(SessionWaits, { session })).over({}, ctx), context, {
		principal: { kind: "worker", session },
	});
	return host.root(
		async (ctx) => {
			const held = await ctx.get(SessionWaits, { session });
			const ended = await until(held.ended, ({ rows }) => rows.length > 0, within("the finished wait", ctx));
			return ended.rows[0]!.at;
		},
		context,
		{ principal: { kind: "person", person, name } },
	);
}
