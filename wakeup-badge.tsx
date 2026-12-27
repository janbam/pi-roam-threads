// Second indicator on Line 2 of a Threads session row: live countdown to the session's next scheduled wakeup,
// with a hover/tap Popover that holds `SessionSchedules` on demand for Pause / Resume / Fire now / Cancel.

import { Button } from "@earendil-works/elanor-react";
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, Popover, useAction, useHeld, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { AlarmIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import { type ScheduleItem, SessionSchedules, type WakeupSummaryRow } from "./schedule-contract.ts";
import styles from "./session-row.module.css";
import { formatCompactWakeup, wakeupTickMs } from "./use-wakeups.ts";

const DETAIL_READ = ["schedules", "globalPause"] as const;

/** Local adaptive clock tick mounted only on rows that actually have an active wakeup. */
function useBadgeNow(targetMs: number, active: boolean): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!active || targetMs <= 0) return;
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const initialNow = Date.now();
		setNow(initialNow);
		if (initialNow >= targetMs) return;

		const tick = () => {
			if (cancelled) return;
			const current = Date.now();
			setNow(current);
			if (current >= targetMs) return;
			timer = setTimeout(tick, wakeupTickMs(targetMs, current));
		};
		timer = setTimeout(tick, wakeupTickMs(targetMs, initialNow));
		return () => {
			cancelled = true;
			if (timer !== undefined) clearTimeout(timer);
		};
	}, [targetMs, active]);
	return now;
}

/**
 * Zero-hook gate for unarmed rows: returns `null` before mounting `usePopup` / `useBadgeNow`,
 * so cancelling a wakeup from inside the popover unmounts popup state cleanly and unarmed rows allocate zero hooks.
 */
export function WakeupBadge({
	session,
	summary,
	globalPaused,
}: {
	readonly session: SessionId;
	readonly summary: WakeupSummaryRow | undefined;
	readonly globalPaused: boolean;
}) {
	if (summary === undefined || (summary.activeCount === 0 && summary.pausedCount === 0)) return null;
	return <ArmedWakeupBadge globalPaused={globalPaused} session={session} summary={summary} />;
}

/** Mounted only for sessions with at least one active or paused wakeup. */
function ArmedWakeupBadge({
	session,
	summary,
	globalPaused,
}: {
	readonly session: SessionId;
	readonly summary: WakeupSummaryRow;
	readonly globalPaused: boolean;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const isActive = !globalPaused && summary.activeCount > 0 && summary.nextRunAt > 0;
	const now = useBadgeNow(summary.nextRunAt, isActive);

	const countdown = isActive ? formatCompactWakeup(summary.nextRunAt, now, t("wakeupDue")) : t("wakeupPausedShort");
	const extra = isActive && summary.activeCount > 1 ? ` +${summary.activeCount - 1}` : "";
	const label = globalPaused
		? t("wakeupGlobalPaused")
		: isActive
			? t("wakeupActive", countdown, summary.activeCount)
			: t("wakeupPaused", summary.pausedCount);
	const title = summary.nextLabel ? `${label} · ${summary.nextLabel}` : label;

	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger
				delay={100}
				openOnHover
				render={
					<button
						aria-label={label}
						className={styles.wakeup}
						data-threads-wakeup=""
						data-wakeup-state={isActive ? "active" : "paused"}
						title={title}
						type="button"
					/>
				}
			>
				<AlarmIcon />
				<span>
					{countdown}
					{extra}
				</span>
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" side="right" sideOffset={4}>
					<Popover.Popup
						aria-label={t("wakeupPopoverLabel")}
						className={styles.wakeups}
						data-threads-wakeup-popup=""
					>
						{popup.open ? <WakeupDetails session={session} /> : null}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** Mounted only while the popover is open so per-session schedule rows are held on demand. */
function WakeupDetails({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(SessionSchedules, { session }, DETAIL_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const manage = held?.can.manage;
	const action = useAction(held);

	const globalPaused = held?.data.globalPause.paused ?? false;
	const rows = (held?.data.schedules.rows ?? [])
		.filter((item) => item.status === "active" || item.status === "paused")
		.sort((a, b) => {
			if (a.status !== b.status) return a.status === "active" ? -1 : 1;
			if (a.effectiveNextRunAt > 0 && b.effectiveNextRunAt > 0) return a.effectiveNextRunAt - b.effectiveNextRunAt;
			return a.createdAt - b.createdAt;
		});

	// Track the soonest future active schedule inside the popover so later rows stay live even if an earlier row is "due".
	const nowSnapshot = Date.now();
	const nextFutureTarget =
		rows.find((item) => item.status === "active" && item.effectiveNextRunAt > nowSnapshot)?.effectiveNextRunAt ?? 0;
	const now = useBadgeNow(nextFutureTarget, !globalPaused && nextFutureTarget > 0);

	if (hold.kind === "loading") return <span className={styles.wakeupSpec}>{t("wakeupLoading")}</span>;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (held === undefined) return null;

	return (
		<div className={styles.wakeupList}>
			{globalPaused ? <div className={styles.wakeupBanner}>{t("wakeupGlobalPaused")}</div> : null}
			<ErrorLine text={action.error} />
			{rows.map((item) => (
				<WakeupItemRow
					globalPaused={globalPaused}
					item={item}
					key={item.id}
					manage={manage}
					now={now}
					pending={action.pending}
					run={action.run}
				/>
			))}
		</div>
	);
}

function WakeupItemRow({
	item,
	globalPaused,
	manage,
	now,
	pending,
	run,
}: {
	readonly item: ScheduleItem;
	readonly globalPaused: boolean;
	readonly manage:
		| {
				readonly pause: (args: { readonly id: string }, ctx: Context) => Promise<unknown>;
				readonly resume: (args: { readonly id: string }, ctx: Context) => Promise<unknown>;
				readonly trigger: (args: { readonly id: string }, ctx: Context) => Promise<unknown>;
				readonly cancel: (args: { readonly id: string }, ctx: Context) => Promise<unknown>;
		  }
		| undefined;
	readonly now: number;
	readonly pending: boolean;
	readonly run: (fn: (ctx: Context) => Promise<unknown>) => Promise<unknown>;
}) {
	const { t } = useMessages(messages);
	const title = item.label ? `${item.shortId} · ${item.label}` : item.shortId;
	const when =
		!globalPaused && item.status === "active" && item.effectiveNextRunAt > 0
			? formatCompactWakeup(item.effectiveNextRunAt, now, t("wakeupDue"))
			: t("wakeupPausedShort");

	return (
		<div className={styles.wakeupLine} data-wakeup-item={item.id} data-wakeup-status={item.status}>
			<div className={styles.wakeupHead}>
				<span className={styles.wakeupName}>{title}</span>
				<span className={styles.wakeupSpec}>
					{item.kind} {item.spec} · {when}
				</span>
			</div>
			<p className={styles.wakeupPrompt}>{item.prompt}</p>
			{manage !== undefined ? (
				<div className={styles.wakeupActions}>
					{item.status === "active" ? (
						<Button
							density="compact"
							disabled={pending}
							hierarchy="tertiary"
							onClick={() => void run((ctx) => manage.pause({ id: item.id }, ctx))}
							type="button"
						>
							{t("wakeupPause")}
						</Button>
					) : (
						<Button
							density="compact"
							disabled={pending}
							hierarchy="tertiary"
							onClick={() => void run((ctx) => manage.resume({ id: item.id }, ctx))}
							type="button"
						>
							{t("wakeupResume")}
						</Button>
					)}
					<Button
						density="compact"
						disabled={pending}
						hierarchy="tertiary"
						onClick={() => void run((ctx) => manage.trigger({ id: item.id }, ctx))}
						type="button"
					>
						{t("wakeupTrigger")}
					</Button>
					<Button
						density="compact"
						disabled={pending}
						hierarchy="tertiary"
						onClick={() => void run((ctx) => manage.cancel({ id: item.id }, ctx))}
						type="button"
					>
						{t("wakeupCancel")}
					</Button>
				</div>
			) : null}
		</div>
	);
}
