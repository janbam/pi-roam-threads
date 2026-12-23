// When a session's wait is over: the Automation plugin (dbachelder.automation) then wakes the agent with an input of
// its own, named "Wait over: …". Known by that text alone, so neither plugin needs the other.

/** A message of a request to the model, as far as this reads it. */
type Message = {
	readonly role: string;
	readonly timestamp?: number;
	readonly content?: string | readonly { readonly type: string; readonly text?: string }[];
};

/** How such an input starts: its sender block, which comes before the words anyone wrote. */
const WAIT_OVER = '<sender kind="plugin" plugin="dbachelder.automation" name="Wait over: ';

/** When the newest wait's input came among the newest ones of `messages`, those the agent hasn't answered; else none. */
export function waitOverAt(messages: readonly Message[]): number | undefined {
	const answered = messages.findLastIndex(({ role }) => role !== "user");
	return messages.slice(answered + 1).findLast(({ content }) => {
		const first = typeof content === "string" ? content : content?.[0]?.text;
		return first?.startsWith(WAIT_OVER) === true;
	})?.timestamp;
}
