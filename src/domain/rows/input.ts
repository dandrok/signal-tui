import wrapAnsi from "wrap-ansi";
import { displayText } from "../display";
import { clampBoundary, selectionRange, type TextBuffer } from "../text-edit";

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
	if (raw.length === 1) {
		const code = raw.charCodeAt(0);
		if (code >= 0x20 && code <= 0x7e) {
			return raw;
		}
		if (raw === "\n" || raw === "\r" || raw === "\t") {
			return " ";
		}
	}
	return displayText(raw).replace(/[\r\n\t]+/g, " ");
}

function clusterWidth(display: string): number {
	if (display.length === 0) {
		return 0;
	}
	if (display.length === 1) {
		const code = display.charCodeAt(0);
		if (code >= 0x20 && code <= 0x7e) {
			return 1;
		}
	}
	return wrapAnsi(`${display}x`, 2, WRAP_PROBE).includes("\n") ? 2 : 1;
}

function measureSlice(text: string, sliceStart: number, sliceEnd: number): Cluster[] {
	const clusters: Cluster[] = [];
	for (const { segment, index } of SEGMENTER.segment(text.slice(sliceStart, sliceEnd))) {
		const display = sanitizeCluster(segment);
		clusters.push({
			rawStart: sliceStart + index,
			rawEnd: sliceStart + index + segment.length,
			display,
			width: clusterWidth(display),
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
): readonly [number, number] {
	const prefix = new Array<number>(clusters.length + 1).fill(0);
	for (let i = 0; i < clusters.length; i++) {
		prefix[i + 1] = (prefix[i] ?? 0) + (clusters[i]?.width ?? 0);
	}
	const cost = (s: number, e: number): number => {
		const textW = (prefix[e] ?? 0) - (prefix[s] ?? 0);
		const leftEllipsis = s > 0 || hasMoreBefore ? 1 : 0;
		const rightEllipsis = e < clusters.length || hasMoreAfter ? 1 : 0;
		const atEnd = e === clusters.length && !hasMoreAfter ? endCursorCells : 0;
		return textW + leftEllipsis + rightEllipsis + atEnd;
	};

	const atEnd = cursorIdx >= clusters.length;
	let start = atEnd ? clusters.length : cursorIdx;
	let end = atEnd ? clusters.length : cursorIdx + 1;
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
	return [start, end];
}

function joinRange(clusters: readonly Cluster[], from: number, to: number): string {
	return clusters
		.slice(from, to)
		.map((cluster) => cluster.display)
		.join("");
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
	const sliceEnd = clampBoundary(buffer.text, Math.min(buffer.text.length, buffer.cursor + budget));
	const hasMoreBefore = sliceStart > 0;
	const hasMoreAfter = sliceEnd < buffer.text.length;
	const clusters = measureSlice(buffer.text, sliceStart, sliceEnd);

	const cursorIdx =
		buffer.cursor >= buffer.text.length ? clusters.length : clusterIndexAt(clusters, buffer.cursor);
	const endCursorCells = isFocused && buffer.cursor >= buffer.text.length ? 1 : 0;
	const [winStartIdx, winEndIdx] = chooseRange(
		clusters,
		cursorIdx,
		cells,
		endCursorCells,
		hasMoreBefore,
		hasMoreAfter,
	);
	const clippedLeft = winStartIdx > 0 || hasMoreBefore;
	const clippedRight = winEndIdx < clusters.length || hasMoreAfter;
	const cursorAtEnd = isFocused && buffer.cursor >= buffer.text.length && !clippedRight;

	const [selStart, selEnd] = selectionRange(buffer);
	if (isFocused && selStart < selEnd) {
		const visSelStart = Math.max(winStartIdx, clusterIndexAt(clusters, selStart));
		const visSelEnd = Math.min(winEndIdx, clusterIndexAt(clusters, selEnd));
		return {
			clippedLeft,
			clippedRight,
			before: joinRange(clusters, winStartIdx, visSelStart),
			selected: joinRange(clusters, visSelStart, visSelEnd),
			cursorChar: "",
			after: joinRange(clusters, visSelEnd, winEndIdx),
			cursorAtEnd: false,
		};
	}

	if (isFocused && cursorIdx < winEndIdx) {
		return {
			clippedLeft,
			clippedRight,
			before: joinRange(clusters, winStartIdx, cursorIdx),
			selected: "",
			cursorChar: clusters[cursorIdx]?.display ?? "",
			after: joinRange(clusters, cursorIdx + 1, winEndIdx),
			cursorAtEnd: false,
		};
	}

	return {
		clippedLeft,
		clippedRight,
		before: joinRange(clusters, winStartIdx, winEndIdx),
		selected: "",
		cursorChar: "",
		after: "",
		cursorAtEnd,
	};
}
