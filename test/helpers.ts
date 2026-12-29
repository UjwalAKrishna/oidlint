import { type Finding, scanSource } from "../src/scan.ts";

export const scan = (
  source: string,
  file: string,
  includeTests = false,
): Finding[] => scanSource(source, file, { disabled: new Set(), includeTests });

/** Scans one snippet and returns "level rule" for each finding. */
export const verdicts = (source: string, file = "src/app.ts"): string[] =>
  scan(source, file).map(({ level, rule }) => `${level} ${rule}`);
