import { RULE_IDS, RULES, type RuleId } from "./rules.ts";
import type { Finding } from "./scan.ts";

export interface Report {
  /** Number of files that were read. */
  files: number;
  findings: readonly Finding[];
}

export interface Summary {
  files: number;
  errors: number;
  warnings: number;
}

type Style = "bold" | "dim" | "red" | "yellow" | "green";

const ANSI: Readonly<Record<Style, number>> = {
  bold: 1,
  dim: 2,
  red: 31,
  green: 32,
  yellow: 33,
};

const MAX_TEXT = 72;

export function summarize({ files, findings }: Report): Summary {
  const errors = findings.filter(({ level }) => level === "error").length;
  return { files, errors, warnings: findings.length - errors };
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** Makes a source line safe and short enough for a terminal. */
function excerpt(text: string): string {
  // Control characters in a scanned file must not reach the terminal.
  const clean = text.replace(/\s+/g, " ").replace(/\p{C}/gu, "\u{fffd}");
  const characters = [...clean];
  return characters.length > MAX_TEXT
    ? `${characters.slice(0, MAX_TEXT - 3).join("")}...`
    : clean;
}

export function renderText(report: Report, color: boolean): string {
  const paint = (style: Style, text: string): string =>
    color ? `\u001b[${ANSI[style]}m${text}\u001b[0m` : text;
  const { files, errors, warnings } = summarize(report);
  const scanned = `${plural(files, "file")} scanned`;
  if (report.findings.length === 0) {
    return `${paint("green", "✓")} No 40-character id assumptions found, ${scanned}\n`;
  }

  const ruleWidth = Math.max(...report.findings.map(({ rule }) => rule.length));
  const lines: string[] = [];
  let file = "";
  for (const finding of report.findings) {
    if (finding.file !== file) {
      if (file !== "") lines.push("");
      file = finding.file;
      lines.push(paint("bold", excerptPath(file)));
    }
    const marker =
      finding.level === "error" ? paint("red", "✗") : paint("yellow", "!");
    const position = `${finding.line}:${finding.column}`.padEnd(7);
    lines.push(
      ` ${marker} ${paint("dim", position)} ${finding.rule.padEnd(ruleWidth)}  ${excerpt(finding.text)}`,
    );
  }

  lines.push("", paint("dim", "How to fix"));
  const seen = new Set<RuleId>(report.findings.map(({ rule }) => rule));
  for (const rule of RULE_IDS) {
    if (seen.has(rule)) {
      lines.push(`   ${rule.padEnd(ruleWidth)}  ${RULES[rule].fix}`);
    }
  }

  const errorCount = plural(errors, "error");
  const warningCount = plural(warnings, "warning");
  const counts = [
    errors > 0 ? paint("red", errorCount) : errorCount,
    warnings > 0 ? paint("yellow", warningCount) : warningCount,
    scanned,
  ].join(", ");
  return `${lines.join("\n")}\n\n${counts}\n`;
}

const excerptPath = (path: string): string =>
  path.replace(/\p{C}/gu, "\u{fffd}");

export function renderJson(report: Report): string {
  const output = {
    version: 1,
    summary: summarize(report),
    findings: report.findings.map((finding) => ({
      ...finding,
      problem: RULES[finding.rule].problem,
      fix: RULES[finding.rule].fix,
    })),
  };
  return `${JSON.stringify(output, null, 2)}\n`;
}
