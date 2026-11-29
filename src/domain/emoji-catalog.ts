import { EMOJI_CATALOG, type EmojiEntry } from "./emoji-entries";

/**
 * Search over the curated emoji table.
 *
 * Deliberately *not* the full Unicode set: CLDR ships ~3600 names and every library that
 * carries them costs a dependency and a few hundred kilobytes, to answer questions nobody asks
 * in a terminal prompt.
 */
export { EMOJI_CATALOG, type EmojiEntry };

/** How many suggestions a prompt shows at once: one row, and five fits an 80-column terminal. */
export const MAX_SUGGESTIONS = 5;

/** Strip spaces, hyphens and underscores so `redheart`, `red-heart` and `red_heart` align. */
const compactName = (value: string): string => value.replace(/[\s_-]+/g, "");

/**
 * The catalogue, flattened once with the names already normalised.
 *
 * Both normalisations are per-name facts, not per-query ones: doing `compactName` inside the
 * search would re-derive hundreds of strings on every keystroke for an answer that never
 * changes.
 */
interface IndexedName {
	readonly name: string;
	/** The name with separators removed, because `redheart` and `thumbs_up` reach their emoji. */
	readonly tight: string;
	/** Catalogue position, so ties keep the order a reader sees in the data file. */
	readonly order: number;
}

const INDEX: readonly IndexedName[] = EMOJI_CATALOG.flatMap((entry, order) =>
	entry.names.map((name) => ({ name, tight: compactName(name), order })),
);

/**
 * Emoji whose names match `query`, best first.
 *
 * Three tiers, because that is what makes a picker feel like it reads minds: an exact name, a
 * name that starts with the query, then a name that contains it. Ties keep the catalogue's
 * order, so the same query always draws the same row — no locale, no sort stability question.
 * An empty query returns the head of the list, which is what the picker opens on.
 */
export function searchEmoji(query: string, limit = MAX_SUGGESTIONS): readonly EmojiEntry[] {
	const needle = query.trim().toLowerCase().replace(/^:/, "").replace(/:$/, "");
	if (needle.length === 0) {
		return EMOJI_CATALOG.slice(0, limit);
	}
	const compact = compactName(needle);

	// One score per catalogue entry, in catalogue order: no map, no lookup back from an emoji
	// string, and the order survives for free — the array *is* the order.
	const scores = new Array<number>(EMOJI_CATALOG.length).fill(3);
	for (const indexed of INDEX) {
		let score = 3;
		if (indexed.name === needle || indexed.tight === compact) {
			score = 0;
		} else if (indexed.name.startsWith(needle) || indexed.tight.startsWith(compact)) {
			score = 1;
		} else if (indexed.name.includes(needle) || indexed.tight.includes(compact)) {
			score = 2;
		}
		if (score < (scores[indexed.order] ?? 3)) {
			scores[indexed.order] = score;
		}
	}

	const matches: Array<{ entry: EmojiEntry; score: number }> = [];
	for (let order = 0; order < scores.length; order++) {
		const score = scores[order] ?? 3;
		const entry = EMOJI_CATALOG[order];
		if (score < 3 && entry !== undefined) {
			matches.push({ entry, score });
		}
	}
	// `sort` is stable, and `matches` is already in catalogue order, so equal scores keep the
	// order the data file is read in.
	return matches
		.sort((left, right) => left.score - right.score)
		.slice(0, limit)
		.map((match) => match.entry);
}
