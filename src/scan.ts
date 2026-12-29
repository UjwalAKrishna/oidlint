import { syntaxOf } from "./languages.ts";
import { maskComments } from "./lexer.ts";
import { type Evidence, evidenceIn, wordsOf } from "./names.ts";
import {
  checkLine,
  handlesBoth,
  type Level,
  mentionsSha256,
  type RuleId,
} from "./rules.ts";

export interface Finding {
  rule: RuleId;
  level: Level;
  file: string;
  /** One-based. */
  line: number;
  /** One-based, in UTF-16 units. */
  column: number;
  /** The line without its indentation. */
  text: string;
}

const MAX_LINE_LENGTH = 2000;
const NEARBY_LINES = 3;
const CONTAINER_LINES = 40;

/** Every rule needs one of these on the line, so most lines are skipped cheaply. */
const CANDIDATE = /4[01]|0{40}|4b825dc6|e69de29b/;
const IGNORE_DIRECTIVE = /\boidlint-ignore\b/;
const MIGRATION = /(?:^|\/)(?:\w*migrations?|migrate|alembic)\//i;

const MERCURIAL = /\b(?:mercurial|hg)\b/;

const TABLE =
  /\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?[`"[]?([\w.]+)|\bcreate_table\s*\(?\s*[:"'](\w+)|^\s*["']?(\w+)["']?\s*:\s*\{?\s*$/i;

function lazy<T>(compute: () => T): () => T {
  let cached: { value: T } | null = null;
  return () => {
    cached ??= { value: compute() };
    return cached.value;
  };
}

/** The closest table or object key above a line that is indented less than the line. */
function containerOf(code: readonly string[], index: number): string | null {
  const indent = (line: string): number => line.search(/\S/);
  const own = indent(code[index] ?? "");
  for (
    let above = index - 1;
    above >= Math.max(0, index - CONTAINER_LINES);
    above -= 1
  ) {
    const line = code[above] ?? "";
    if (indent(line) < 0 || indent(line) >= own) continue;
    const match = TABLE.exec(line);
    return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
  }
  return null;
}

/** Rust keeps unit tests in a module at the end of the file they test. */
function withoutRustTests(code: string): string {
  const start = code.search(/^\s*#\[cfg\(test\)\]\s*(?:pub\s+)?mod\s/m);
  return start < 0 ? code : code.slice(0, start);
}

export interface ScanOptions {
  disabled: ReadonlySet<RuleId>;
  includeTests: boolean;
}

/** Scans one file. `file` is the slash-separated path shown in the report. */
export function scanSource(
  source: string,
  file: string,
  { disabled, includeTests }: ScanOptions,
): Finding[] {
  const syntax = syntaxOf(file, source);
  if (syntax === null || !CANDIDATE.test(source)) return [];
  // Mercurial ids are 40 hex digits too, and SHA-256 repositories do not change them.
  if (MERCURIAL.test(wordsOf(file).join(" "))) return [];

  const masked = maskComments(source, syntax);
  const fileCode =
    syntax === "rust" && !includeTests ? withoutRustTests(masked) : masked;
  const code = fileCode.split(/\r?\n/);
  const lines = source.split(/\r?\n/);
  const path: Evidence = evidenceIn(file);
  const fileHandlesBoth = lazy(
    () => handlesBoth(fileCode) || mentionsSha256(fileCode),
  );
  const findings: Finding[] = [];

  for (const [index, lineCode] of code.entries()) {
    const text = lines[index] ?? "";
    if (text.length > MAX_LINE_LENGTH || !CANDIDATE.test(lineCode)) continue;
    if (
      IGNORE_DIRECTIVE.test(text) ||
      IGNORE_DIRECTIVE.test(lines[index - 1] ?? "")
    ) {
      continue;
    }
    const around = (from: readonly string[]): string =>
      from
        .slice(Math.max(0, index - NEARBY_LINES), index + NEARBY_LINES + 1)
        .map((line) => line.slice(0, MAX_LINE_LENGTH))
        .join("\n");
    const match = checkLine(
      {
        code: lineCode,
        line: evidenceIn(text),
        near: lazy(() => evidenceIn(around(lines))),
        nearHandlesBoth: () => handlesBoth(around(code)),
        path,
        fileHandlesBoth,
        container: lazy(() => containerOf(code, index)),
      },
      disabled,
    );
    if (match === null) continue;
    findings.push({
      rule: match.rule,
      // A migration records the past, and a later one may already widen the column.
      level: MIGRATION.test(file) ? "warning" : match.level,
      file,
      line: index + 1,
      column: match.index + 1,
      text: text.trim(),
    });
  }
  return findings;
}
