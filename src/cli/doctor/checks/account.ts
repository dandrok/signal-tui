import { normalizeAccountId } from "../../../domain/ids";
import type { Check, LinkedAccount, Probes } from "../types";

function matchesAccount(entry: LinkedAccount, target: string): boolean {
	return entry.number === target || entry.aci === target;
}

function formatAccount(entry: LinkedAccount): string {
	if (entry.number !== null && entry.aci !== null) {
		return `${entry.number} (${entry.aci})`;
	}
	return entry.number ?? entry.aci ?? "unknown";
}

/**
 * The linked account, when one was asked for.
 *
 * "Could not list" and "listed, but it is not there" are different failures with different
 * fixes, so the detail says which one happened instead of collapsing both into "not linked".
 */
export function accountCheck(probes: Probes, account: string | undefined): readonly Check[] {
	if (account === undefined) {
		return [];
	}
	const target = normalizeAccountId(account) ?? account;
	const linked = probes.accounts?.some((entry) => matchesAccount(entry, target)) ?? false;
	return [
		{
			name: "linked account",
			status: linked ? "ok" : "fail",
			detail: linked
				? target
				: probes.accounts === null
					? "could not list accounts"
					: probes.accounts.length === 0
						? `no accounts linked (wanted ${target})`
						: `not linked (have ${probes.accounts.map(formatAccount).join(", ")})`,
			hint: linked ? undefined : "link it with: signal-cli link -n signal-tui",
		},
	];
}
