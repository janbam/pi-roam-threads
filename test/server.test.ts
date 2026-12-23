// The server's part on Pi Roam's real server: who may tell it things, and a refresh going on past a failure.
import assert from "node:assert/strict";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	until,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner, type PagePerson, type TestServer, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { SessionPulls, SessionWaits } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const GOOD = "https://github.com/acme/web-shop/pull/482";
const BROKEN = "https://github.com/acme/billing/pull/97";
const PATH = process.env.PATH;

let t: TestServer;
let bin: string;
let person: PagePerson;
let session: SessionId;
let machine: MachineId;

type Run = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => Promise<T>;
const asServer: Run = (fn) => t.host.root(fn, context);
const asWorker =
	(of: SessionId): Run =>
	(fn) =>
		t.host.root(fn, context, { principal: { kind: "worker", session: of } });
const asPerson: Run = async (fn) => (await t.client(person, context)).root(fn, context);

const made = (name: string) =>
	asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: person.person } as const;
		const workspace = await things.pi({}, ctx);
		return sessionOf(
			(await makeWorkspace(things, SessionWorkspace, { workspace, name, input: {}, by }, ctx)).workspace,
		);
	});

beforeEach(async () => {
	bin = await mkdtemp(join(tmpdir(), "threads-"));
	// GitHub's CLI, which for one pull request ends well and says nothing.
	const gh = join(bin, "gh");
	const answer = '{"title":"Fix the till","state":"MERGED","isDraft":false}';
	await writeFile(gh, `#!/bin/sh\ncase "$3" in *billing*) ;; *) echo '${answer}' ;; esac\n`);
	await chmod(gh, 0o755);
	process.env.PATH = `${bin}${delimiter}${PATH}`;
	t = await testServer({ plugins: [ROOT] }, context);
	person = await owner(t, context);
	session = await made("Till");
	machine = await asServer(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
	);
});

afterEach(async () => {
	await t.close(context);
	process.env.PATH = PATH;
	await rm(bin, { recursive: true });
});

const found = (run: Run, urls: readonly string[]) =>
	run(async (ctx) =>
		(await ctx.get(SessionPulls, { session })).found({ urls: [...urls], machine, changed: false }, ctx),
	);
const over = (run: Run) => run(async (ctx) => (await ctx.get(SessionWaits, { session })).over({}, ctx));
/** What a person in the session sees: its pull requests and its last finished wait. */
const seen = () =>
	asPerson(async (ctx) => {
		const loaded = within("the lists", ctx);
		const pulls = await until((await ctx.get(SessionPulls, { session })).pulls, () => true, loaded);
		const ended = await until((await ctx.get(SessionWaits, { session })).ended, () => true, loaded);
		return { pulls: pulls.rows, ended: ended.rows };
	});

it("takes pull requests and finished waits from the session's own worker only", async () => {
	const other = asWorker(await made("Another"));
	for (const run of [asPerson, other]) {
		await assert.rejects(found(run, [GOOD]));
		await assert.rejects(over(run));
	}
	assert.deepEqual(await seen(), { pulls: [], ended: [] });
	await found(asWorker(session), [GOOD]);
	await over(asWorker(session));
	const { pulls, ended } = await seen();
	assert.deepEqual([pulls.map(({ url }) => url), ended.length], [[GOOD], 1]);
});

it("reads the other pull requests past one that can't be read, for a person who sees the session", async () => {
	await found(asWorker(session), [GOOD]);
	await found(asWorker(session), [BROKEN]);
	await asPerson(async (ctx) => (await ctx.get(SessionPulls, { session })).refresh({}, ctx));
	const states = new Map((await seen()).pulls.map(({ url, title, state }) => [url, [title, state]]));
	assert.deepEqual(states.get(GOOD), ["Fix the till", "merged"]);
	assert.deepEqual(states.get(BROKEN), ["", "open"]);
});
