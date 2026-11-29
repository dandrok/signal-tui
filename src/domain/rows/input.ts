import wrapAnsi from "wrap-ansi";
import { displayInput } from "../display";
import { clampBoundary, nextGraphemeOffset, selectionRange, type TextBuffer } from "../text-edit";

/**
 * Cursor-centered single-row viewport over a `TextBuffer`.
 *
 * Measures only a bounded window around `buffer.cursor` so pasting megabytes never scans the
 * full string, while guaranteeing the cursor and any active selection stay within `totalCells`.
 */
export interface InputWindow {
	readonly clippedLeft: boolean;
	readonly clippedRight: boolean;
	readonly before: string;
	readonly selected: string;
	readonly cursorChar: string;
	readonly after: string;
	readonly cursorAtEnd: boolean;
}

interface Cluster {
	readonly rawStart: number;
	readonly rawEnd: number;
	readonly display: string;
	readonly width: number;
}

const SEGMENTER = new Intl.Segmenter("en", { granularity: "grapheme" });
const WRAP_PROBE = { trim: false, hard: true, wordWrap: false } as const;

function sanitizeCluster(raw: string): string {
	const code = raw.length === 1 ? raw.charCodeAt(0) : -1;
	return code >= 0x20 && code <= 0x7e ? raw : displayInput(raw);
}

/** Terminal cell width of a single-line display string, measured via `wrapAnsi`. */
export function displayWidth(text: string): number {
	if (text.length === 0) {
		return 0;
	}
	const code = text.length === 1 ? text.charCodeAt(0) : -1;
	if (code >= 0x20 && code <= 0x7e) {
		return 1;
	}
	let width = 1;
	const max = text.length * 2 + 2;
	while (width <= max && wrapAnsi(`${text}x`, width, WRAP_PROBE).includes("\n")) {
		width += 1;
	}
	return width - 1;
}

function measureSlice(text: string, sliceStart: number, sliceEnd: number): Cluster[] {
	const clusters: Cluster[] = [];
	for (const { segment, index } of SEGMENTER.segment(text.slice(sliceStart, sliceEnd))) {
		const display = sanitizeCluster(segment);
		clusters.push({
			rawStart: sliceStart + index,
			rawEnd: sliceStart + index + segment.length,
			display,
			width: displayWidth(display),
		});
	}
	return clusters;
}

function chooseRange(
	clusters: readonly Cluster[],
	cursorIdx: number,
	totalCells: number,
	endCursorCells: number,
	hasMoreBefore: boolean,
	hasMoreAfter: boolean,
): readonly [number, number, boolean, boolean] {
	const prefix = new Array<number>(clusters.length + 1).fill(0);
	for (let i = 0; i < clusters.length; i++) {
		prefix[i + 1] = (prefix[i] ?? 0) + (clusters[i]?.width ?? 0);
	}
	const needsLeft = (s: number): boolean => s > 0 || hasMoreBefore;
	const needsRight = (e: number): boolean => e < clusters.length || hasMoreAfter;
	const cost = (s: number, e: number): number => {
		const textW = (prefix[e] ?? 0) - (prefix[s] ?? 0);
		const atEnd = e === clusters.length && !hasMoreAfter ? endCursorCells : 0;
		return textW + (needsLeft(s) ? 1 : 0) + (needsRight(e) ? 1 : 0) + atEnd;
	};

	const atEnd = cursorIdx >= clusters.length;
	let start = atEnd ? clusters.length : cursorIdx;
	let end = atEnd ? clusters.length : cursorIdx + 1;
	if (cost(start, end) > totalCells) {
		const atEndCost = end === clusters.length && !hasMoreAfter ? endCursorCells : 0;
		const baseW = (prefix[end] ?? 0) - (prefix[start] ?? 0) + atEndCost;
		if (baseW > totalCells) {
			return [start, start, true, false];
		}
		const keepL = needsLeft(start) && baseW + 1 <= totalCells;
		const keepR = !keepL && needsRight(end) && baseW + 1 <= totalCells;
		return [start, end, keepL, keepR];
	}

	const leftGoal = atEnd
		? Math.max(0, totalCells - endCursorCells - 1)
		: Math.floor(totalCells * 0.65);
	while (
		start > 0 &&
		(prefix[cursorIdx] ?? 0) - (prefix[start - 1] ?? 0) <= leftGoal &&
		cost(start - 1, end) <= totalCells
	) {
		start -= 1;
	}
	while (end < clusters.length && cost(start, end + 1) <= totalCells) {
		end += 1;
	}
	while (start > 0 && cost(start - 1, end) <= totalCells) {
		start -= 1;
	}
	while (end < clusters.length && cost(start, end + 1) <= totalCells) {
		end += 1;
	}
	return [start, end, needsLeft(start), needsRight(end)];
}

function clusterIndexAt(clusters: readonly Cluster[], offset: number): number {
	for (let i = 0; i < clusters.length; i++) {
		const cluster = clusters[i];
		if (cluster !== undefined && offset <= cluster.rawStart) {
			return i;
		}
	}
	return clusters.length;
}

export function inputWindow(buffer: TextBuffer, totalCells: number, isFocused = true): InputWindow {
	const cells = Math.max(1, totalCells);
	const budget = Math.max(64, cells * 12);
	const sliceStart = clampBoundary(buffer.text, Math.max(0, buffer.cursor - budget));
	// The right edge is the first cluster end at or after the limit: snapping it inward would
	// drop the cursor's own cluster when that cluster is wider than the whole budget.
	const rawEnd = Math.min(buffer.text.length, buffer.cursor + budget);
	const sliceEnd =
		clampBoundary(buffer.text, rawEnd) === rawEnd
			? rawEnd
			: nextGraphemeOffset(buffer.text, rawEnd);
	const clusters = measureSlice(buffer.text, sliceStart, sliceEnd);
	const cursorIdx =
		buffer.cursor >= buffer.text.length ? clusters.length : clusterIndexAt(clusters, buffer.cursor);
	const endCursorCells = isFocused && buffer.cursor >= buffer.text.length ? 1 : 0;
	const [winStart, winEnd, clippedLeft, clippedRight] = chooseRange(
		clusters,
		cursorIdx,
		cells,
		endCursorCells,
		sliceStart > 0,
		sliceEnd < buffer.text.length,
	);
	const join = (from: number, to: number): string =>
		clusters
			.slice(from, to)
			.map((cluster) => cluster.display)
			.join("");
	const cursorAtEnd = isFocused && buffer.cursor >= buffer.text.length && !clippedRight;
	const [selStart, selEnd] = selectionRange(buffer);

	if (isFocused && selStart < selEnd) {
		const visStart = Math.max(winStart, clusterIndexAt(clusters, selStart));
		const visEnd = Math.min(winEnd, clusterIndexAt(clusters, selEnd));
		return {
			clippedLeft,
			clippedRight,
			before: join(winStart, visStart),
			selected: join(visStart, visEnd),
			cursorChar: "",
			after: join(visEnd, winEnd),
			cursorAtEnd: false,
		};
	}
	if (isFocused && cursorIdx < winEnd) {
		return {
			clippedLeft,
			clippedRight,
			before: join(winStart, cursorIdx),
			selected: "",
			cursorChar: clusters[cursorIdx]?.display ?? "",
			after: join(cursorIdx + 1, winEnd),
			cursorAtEnd: false,
		};
	}
	return {
		clippedLeft,
		clippedRight,
		before: join(winStart, winEnd),
		selected: "",
		cursorChar: "",
		after: "",
		cursorAtEnd,
	};
}
