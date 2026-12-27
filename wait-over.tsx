// Ends a session's snooze once its agent's wait is over: mounted, showing nothing, for each snoozed session.
// Delegates writes to the rail's single return coordinator so agent-wait returns share dedup and stale-snooze guards.
import type { SelectionRow, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { SessionWaits } from "./contract.ts";
import { wokenAt } from "./grouping.ts";

const READ = ["ended"] as const;

export function WaitOver({
	row,
	onReturn,
}: {
	readonly row: SelectionRow<WorkspaceId>;
	readonly onReturn: (row: SelectionRow<WorkspaceId>, at: number) => void;
}) {
	// Cast: a session is a workspace, by the same id.
	const session = row.row as unknown as SessionId;
	const waits = useHeld(SessionWaits, { session }, READ);
	const ended = waits.kind === "ready" ? waits.held.data.ended.rows[0]?.at : undefined;
	const at = wokenAt(row, ended);
	useEffect(() => {
		if (at !== undefined) onReturn(row, at);
	}, [onReturn, row, at]);
	return null;
}
