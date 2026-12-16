import { Box, Text } from "ink";
import { wrappedRows } from "../domain/rows";

const NARROW_BANNER_COLUMNS = 56;
const MAX_BANNER_ROWS = 2;

export function updateBannerBody(latestVersion: string, columns: number): string {
	return columns < NARROW_BANNER_COLUMNS
		? `v${latestVersion} · signal-tui update`
		: `v${latestVersion} available · run signal-tui update`;
}

/** Exact row height occupied by the update banner at `columns`, matching its wrapper. */
export function updateBannerRows(latestVersion: string, columns: number): number {
	const text = `[update] ${updateBannerBody(latestVersion, columns)}`;
	const innerWidth = Math.max(1, columns - 2);
	return Math.min(MAX_BANNER_ROWS, Math.max(1, wrappedRows(text, innerWidth)));
}

export interface UpdateBannerProps {
	readonly latestVersion: string;
	readonly columns: number;
	readonly rows: number;
}

export function UpdateBanner({ latestVersion, columns, rows }: UpdateBannerProps) {
	return (
		<Box paddingX={1} height={rows} overflow="hidden" flexShrink={0}>
			<Text dimColor>
				<Text color="green">[update]</Text> {updateBannerBody(latestVersion, columns)}
			</Text>
		</Box>
	);
}
