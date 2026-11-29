/**
 * Grapheme and word boundary helpers over UTF-16 code-unit offsets.
 *
 * Scans a bounded local slice around `offset` (adjusting slice starts for UTF-16 surrogate
 * boundaries, regional-indicator pairing parity, and multi-unit clusters) so moving or clamping
 * a cursor stays O(1) for ordinary text even on megabyte-sized pasted drafts.
 */

const SEGMENTER = new Intl.Segmenter("en", { granularity: "grapheme" });
const WORD_CHAR = /[\p{L}\p{N}_]/u;
const SPACE_CHAR = /\s/u;
const JOINING_OR_EXTEND = /(?:\u200D|\p{Grapheme_Extend})/u;
const INITIAL_WINDOW = 64;

interface SegmentSlice {
	readonly start: number;
	readonly segments: readonly { readonly segment: string; readonly index: number }[];
}

function isLowSurrogate(code: number): boolean {
	return code >= 0xdc00 && code <= 0xdfff;
}

function isHighSurrogate(code: number): boolean {
	return code >= 0xd800 && code <= 0xdbff;
}

function isRegionalIndicatorAt(text: string, index: number): boolean {
	if (index < 0 || index + 1 >= text.length) {
		return false;
	}
	return (
		text.charCodeAt(index) === 0xd83c &&
		text.charCodeAt(index + 1) >= 0xdde6 &&
		text.charCodeAt(index + 1) <= 0xddff
	);
}

/** Aligns `rawStart` to a context-valid UTF-16 boundary for UAX #29 segmentation. */
function contextValidStart(text: string, rawStart: number): number {
	if (rawStart <= 0) {
		return 0;
	}
	let start = rawStart;
	if (isLowSurrogate(text.charCodeAt(start)) && isHighSurrogate(text.charCodeAt(start - 1))) {
		start -= 1;
	}
	// Regional indicators pair from the start of their contiguous run (GB12/GB13).
	let riCount = 0;
	let probe = start;
	while (probe >= 2 && isRegionalIndicatorAt(text, probe - 2)) {
		riCount += 1;
		probe -= 2;
	}
	if (riCount % 2 === 1) {
		start -= 2;
	}
	return Math.max(0, start);
}

function hasUnsafeLeftEdge(text: string, start: number): boolean {
	if (start <= 0) {
		return false;
	}
	const prev = text.slice(Math.max(0, start - 2), start);
	const next = text.slice(start, Math.min(text.length, start + 2));
	return prev.endsWith("\u200D") || JOINING_OR_EXTEND.test(next);
}

function segmentsBefore(text: string, offset: number): SegmentSlice {
	let lookback = INITIAL_WINDOW;
	while (true) {
		const start = contextValidStart(text, Math.max(0, offset - lookback));
		const segments = [...SEGMENTER.segment(text.slice(start, offset))];
		if (start === 0 || (segments.length > 1 && !hasUnsafeLeftEdge(text, start))) {
			return { start, segments };
		}
		lookback *= 2;
	}
}

function segmentAt(
	text: string,
	offset: number,
): { readonly start: number; readonly length: number } {
	let look = INITIAL_WINDOW;
	while (true) {
		const start = contextValidStart(text, Math.max(0, offset - look));
		const end = Math.min(text.length, offset + look);
		const segments = [...SEGMENTER.segment(text.slice(start, end))];
		const matchedIdx = segments.findIndex((entry) => {
			const absStart = start + entry.index;
			return offset >= absStart && offset < absStart + entry.segment.length;
		});
		const crossesLeft =
			start > 0 && (matchedIdx <= 0 || hasUnsafeLeftEdge(text, start) || segments.length <= 1);
		const crossesRight =
			end < text.length && (matchedIdx === segments.length - 1 || segments.length <= 1);
		if (!crossesLeft && !crossesRight) {
			const matched = matchedIdx === -1 ? undefined : segments[matchedIdx];
			return matched === undefined
				? { start: text.length, length: 0 }
				: { start: start + matched.index, length: matched.segment.length };
		}
		look *= 2;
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
	return segmentAt(text, offset).start;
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
	const seg = segmentAt(text, pos);
	return seg.start + seg.length;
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
