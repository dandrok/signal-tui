/**
 * Grapheme and word boundary helpers over UTF-16 code-unit offsets.
 *
 * Scans a bounded local slice around `offset` (expanding only if a single cluster spans the
 * window) so moving or clamping a cursor stays O(1) even on megabyte-sized pasted drafts.
 */

const SEGMENTER = new Intl.Segmenter("en", { granularity: "grapheme" });
const WORD_CHAR = /[\p{L}\p{N}_]/u;
const SPACE_CHAR = /\s/u;
const INITIAL_WINDOW = 64;

interface SegmentSlice {
	readonly start: number;
	readonly segments: readonly { readonly segment: string; readonly index: number }[];
}

function segmentsBefore(text: string, offset: number): SegmentSlice {
	let lookback = INITIAL_WINDOW;
	while (true) {
		const start = Math.max(0, offset - lookback);
		const segments = [...SEGMENTER.segment(text.slice(start, offset))];
		if (start === 0 || segments.length > 1) {
			return { start, segments };
		}
		lookback *= 2;
	}
}

function segmentsAfter(text: string, offset: number): SegmentSlice {
	let lookahead = INITIAL_WINDOW;
	while (true) {
		const end = Math.min(text.length, offset + lookahead);
		const segments = [...SEGMENTER.segment(text.slice(offset, end))];
		if (end === text.length || segments.length > 1) {
			return { start: offset, segments };
		}
		lookahead *= 2;
	}
}

/** Clamps `offset` to `[0, text.length]` and snaps inward to a grapheme cluster start. */
export function clampBoundary(text: string, offset: number): number {
	if (offset <= 0) {
		return 0;
	}
	if (offset >= text.length) {
		return text.length;
	}
	let look = INITIAL_WINDOW;
	while (true) {
		const start = Math.max(0, offset - look);
		const end = Math.min(text.length, offset + look);
		const segments = [...SEGMENTER.segment(text.slice(start, end))];
		const crossesLeft = start > 0 && segments.length <= 1;
		const crossesRight = end < text.length && segments.length <= 1;
		if (!crossesLeft && !crossesRight) {
			for (const entry of segments) {
				const absStart = start + entry.index;
				const absEnd = absStart + entry.segment.length;
				if (offset >= absStart && offset < absEnd) {
					return absStart;
				}
			}
			return text.length;
		}
		look *= 2;
	}
}

export function prevGraphemeOffset(text: string, offset: number): number {
	const pos = clampBoundary(text, offset);
	if (pos <= 0) {
		return 0;
	}
	const { start, segments } = segmentsBefore(text, pos);
	const last = segments[segments.length - 1];
	return last === undefined ? 0 : start + last.index;
}

export function nextGraphemeOffset(text: string, offset: number): number {
	const pos = clampBoundary(text, offset);
	if (pos >= text.length) {
		return text.length;
	}
	const { segments } = segmentsAfter(text, pos);
	const first = segments[0];
	return first === undefined ? text.length : pos + first.segment.length;
}

type ClusterKind = "space" | "word" | "symbol";

function clusterKind(cluster: string): ClusterKind {
	if (SPACE_CHAR.test(cluster)) {
		return "space";
	}
	return WORD_CHAR.test(cluster) ? "word" : "symbol";
}

function stepWord(text: string, offset: number, forward: boolean): number {
	let pos = clampBoundary(text, offset);
	const step = forward ? nextGraphemeOffset : prevGraphemeOffset;
	const atLimit = (p: number): boolean => (forward ? p >= text.length : p <= 0);
	const sliceFor = (a: number, b: number): string =>
		forward ? text.slice(a, b) : text.slice(b, a);

	while (!atLimit(pos)) {
		const next = step(text, pos);
		if (clusterKind(sliceFor(pos, next)) !== "space") {
			break;
		}
		pos = next;
	}
	if (atLimit(pos)) {
		return forward ? text.length : 0;
	}
	const firstNext = step(text, pos);
	const kind = clusterKind(sliceFor(pos, firstNext));
	pos = firstNext;
	while (!atLimit(pos)) {
		const next = step(text, pos);
		if (clusterKind(sliceFor(pos, next)) !== kind) {
			break;
		}
		pos = next;
	}
	return pos;
}

export function prevWordOffset(text: string, offset: number): number {
	return stepWord(text, offset, false);
}

export function nextWordOffset(text: string, offset: number): number {
	return stepWord(text, offset, true);
}
