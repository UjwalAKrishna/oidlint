#!/usr/bin/env node
import { readFile, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import {
  discoverFiles,
  globToRegExp,
  isNotFound,
  readSource,
} from "./discover.ts";
import { isTest, isVendored, mayBeCode, syntaxOf } from "./languages.ts";
import { type Report, renderJson, renderText, summarize } from "./report.ts";
import { isRuleId, RULE_IDS, type RuleId } from "./rules.ts";
import { renderSarif } from "./sarif.ts";
import { type Finding, type ScanOptions, scanSource } from "./scan.ts";

const HELP = `Usage: oidlint [path...] [flags]

Finds code that assumes a Git object id is 40 characters long. In a SHA-256
repository it is 64.

  path                 File or directory to scan (default: .)

Flags:
  --files-from <file>  Also scan the paths listed in a file, one per line; - is stdin
  --ignore <glob>      Skip matching paths (*, **, ?); repeatable
  --disable <rule>     Turn a rule off; repeatable
  --include-tests      Also scan test files
  --strict             Exit 1 on warnings too
  --json               Print a JSON report
  --sarif              Print a SARIF 2.1.0 log
  --no-color           Disable colour (also: NO_COLOR); FORCE_COLOR=1 forces it on
  -h, --help           Show this help
  -v, --version        Show the version

Rules: ${RULE_IDS.join(", ")}

Exit codes: 0 no errors, 1 findings, 2 usage or runtime error
`;

const BATCH_SIZE = 64;

function parseArguments(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "files-from": { type: "string" },
      ignore: { type: "string", multiple: true, default: [] },
      disable: { type: "string", multiple: true, default: [] },
      "include-tests": { type: "boolean", default: false },
      strict: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      sarif: { type: "boolean", default: false },
      "no-color": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });
  if (values.json && values.sarif) {
    throw new Error("--json and --sarif cannot be used together");
  }
  const disabled = new Set<RuleId>();
  for (const rule of values.disable) {
    if (!isRuleId(rule)) {
      throw new Error(`Unknown rule "${rule}". Rules: ${RULE_IDS.join(", ")}`);
    }
    disabled.add(rule);
  }
  return { ...values, disabled, paths: positionals };
}

async function readVersion(): Promise<string> {
  const manifest: unknown = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  if (
    typeof manifest !== "object" ||
    manifest === null ||
    !("version" in manifest) ||
    typeof manifest.version !== "string"
  ) {
    throw new Error("Could not read the version from package.json");
  }
  return manifest.version;
}

async function readPathList(source: string): Promise<string[]> {
  const list =
    source === "-" ? await text(process.stdin) : await readFile(source, "utf8");
  return list.split(/\r?\n/).filter((path) => path !== "");
}

/** The path shown in reports: relative to the working directory when the file is inside it. */
function displayPath(path: string): string {
  const fromHere = relative(process.cwd(), path);
  const isOutside = /^\.\.(?:[\\/]|$)/.test(fromHere) || isAbsolute(fromHere);
  return (isOutside ? path : fromHere).replaceAll("\\", "/");
}

interface Selection {
  ignore: readonly string[];
  includeTests: boolean;
}

/**
 * Resolves files and directories to the files to scan. A file named directly is always scanned
 * unless --ignore matches it. Tests and vendored code are left out only below a directory.
 */
async function collectFiles(
  paths: readonly string[],
  { ignore, includeTests }: Selection,
): Promise<string[]> {
  const patterns = ignore.map(globToRegExp);
  const files = new Set<string>();
  const add = (path: string): void => {
    const shown = displayPath(path);
    if (!patterns.some((pattern) => pattern.test(shown))) files.add(path);
  };
  for (const path of paths) {
    const absolute = resolve(path);
    let isDirectory: boolean;
    try {
      isDirectory = (await stat(absolute)).isDirectory();
    } catch (error) {
      if (isNotFound(error)) throw new Error(`Path not found: ${path}`);
      throw error;
    }
    if (!isDirectory) {
      add(absolute);
      continue;
    }
    for (const file of await discoverFiles(absolute, ignore)) {
      if (
        mayBeCode(file) &&
        !isVendored(file) &&
        (includeTests || !isTest(file))
      ) {
        add(join(absolute, file));
      }
    }
  }
  return [...files];
}

async function scanFiles(
  files: readonly string[],
  options: ScanOptions,
): Promise<Report> {
  const findings: Finding[] = [];
  let scanned = 0;
  // Reading in batches keeps the order of the report and limits the number of open files.
  for (let start = 0; start < files.length; start += BATCH_SIZE) {
    const batch = files.slice(start, start + BATCH_SIZE);
    const sources = await Promise.all(batch.map(readSource));
    for (const [index, file] of batch.entries()) {
      const source = sources[index] ?? null;
      if (source === null || syntaxOf(displayPath(file), source) === null)
        continue;
      scanned += 1;
      findings.push(...scanSource(source, displayPath(file), options));
    }
  }
  return { files: scanned, findings };
}

function useColor(isDisabled: boolean): boolean {
  const { NO_COLOR, FORCE_COLOR } = process.env;
  const isSupported = FORCE_COLOR
    ? FORCE_COLOR !== "0"
    : process.stdout.isTTY === true;
  return isSupported && !NO_COLOR && !isDisabled;
}

async function run(args: string[]): Promise<number> {
  const options = parseArguments(args);
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`${await readVersion()}\n`);
    return 0;
  }

  const listFile = options["files-from"];
  const paths =
    listFile === undefined
      ? options.paths
      : [...options.paths, ...(await readPathList(listFile))];
  // An empty list means that nothing changed, not that everything should be scanned.
  if (paths.length === 0 && listFile === undefined) paths.push(".");

  const { ignore, disabled, "include-tests": includeTests } = options;
  const files = await collectFiles(paths, { ignore, includeTests });
  const report = await scanFiles(files, { disabled, includeTests });

  if (options.json) {
    process.stdout.write(renderJson(report));
  } else if (options.sarif) {
    process.stdout.write(renderSarif(report.findings, await readVersion()));
  } else {
    process.stdout.write(renderText(report, useColor(options["no-color"])));
  }

  const { errors, warnings } = summarize(report);
  return errors > 0 || (options.strict && warnings > 0) ? 1 : 0;
}

// Setting exitCode instead of calling process.exit lets piped output finish.
try {
  process.exitCode = await run(process.argv.slice(2));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(
    `oidlint: ${message}\nRun "oidlint --help" for usage.\n`,
  );
  process.exitCode = 2;
}
