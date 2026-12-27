// Self-contained `// roam-test: server` setup that stages a lightweight in-memory `janbam.schedule` stub plugin
// in a temporary directory outside `pi-roam-threads`, so wakeup component tests need no external repo layout.

import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE_DIR = fileURLToPath(new URL("./fixtures/schedule-stub", import.meta.url));

/** Copies the in-repo `janbam.schedule` stub fixture into a temp directory outside the plugin root. */
export async function server() {
	const dir = await mkdtemp(join(tmpdir(), "threads-schedule-stub-"));
	await copyFile(join(FIXTURE_DIR, "plugin.json"), join(dir, "plugin.json"));
	await copyFile(join(FIXTURE_DIR, "server.ts"), join(dir, "server.ts"));
	return {
		options: { plugins: [dir] },
		close: () => rm(dir, { recursive: true, force: true }),
	};
}
