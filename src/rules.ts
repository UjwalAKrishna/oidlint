import {
  classifyName,
  classifySizeName,
  type Evidence,
  evidenceIn,
  lastName,
  type NameKind,
} from "./names.ts";

export const RULES = {
  "hex-regex": {
    summary: "Regex that matches 40 hex characters",
    problem: "This pattern does not match a whole 64-character id.",
    fix: "Accept both lengths, for example (?:[0-9a-f]{40}|[0-9a-f]{64}).",
  },
  "length-check": {
    summary: "Id length compared with 40",
    problem: "This length is wrong for a 64-character id.",
    fix: "Accept 40 and 64, or ask Git: git rev-parse --show-object-format.",
  },
  "fixed-width": {
    summary: "Column or buffer 40 characters wide",
    problem: "A 64-character id does not fit in this column or buffer.",
    fix: "Widen it to at least 64 characters (65 for a C string).",
  },
  truncate: {
    summary: "Id cut to 40 characters",
    problem: "This cuts a 64-character id to a prefix of 40.",
    fix: "Split on the separator, or keep the id as Git printed it.",
  },
  "known-id": {
    summary: "SHA-1 zero, empty-tree or empty-blob id",
    problem: "This constant has another value in a SHA-256 repository.",
    fix: "Match any run of zeros (/^0+$/), or derive the id with git hash-object.",
  },
} as const satisfies Record<
  string,
  { summary: string; problem: string; fix: string }
>;

export type RuleId = keyof typeof RULES;
export type Level = "error" | "warning";

export const RULE_IDS = Object.keys(RULES) as RuleId[];

export const isRuleId = (value: string): value is RuleId =>
  Object.hasOwn(RULES, value);

/** A line to check and what surrounds it. */
export interface LineContext {
  /** The line without comments. */
  code: string;
  /** What the whole line says, comments included. */
  line: Evidence;
  /** What the lines around it say. Computed on demand. */
  near: () => Evidence;
  /** Whether the code around the line handles 64 characters too. */
  nearHandlesBoth: () => boolean;
  /** What the file path says. */
  path: Evidence;
  /** Whether anything in the file shows that it knows about SHA-256 repositories. */
  fileHandlesBoth: () => boolean;
  /** Name of the CREATE TABLE or schema object that contains the line, if any. */
  container: () => string | null;
}

export interface Match {
  rule: RuleId;
  level: Level;
  /** Zero-based offset in the line. */
  index: number;
}

type Check = (context: LineContext) => Omit<Match, "rule"> | null;

/** The first match of a pattern for which `judge` finds enough evidence. */
function firstMatch(
  code: string,
  pattern: RegExp,
  judge: (match: RegExpExecArray) => Level | null,
): Omit<Match, "rule"> | null {
  for (const match of code.matchAll(pattern)) {
    const level = judge(match);
    // An expression may drag in an opening parenthesis, as in `if (sha.length`.
    const lead = /^[(!]*/.exec(match[0])?.[0].length ?? 0;
    if (level !== null) return { level, index: match.index + lead };
  }
  return null;
}

function firstOf(
  attempts: Iterable<Omit<Match, "rule"> | null>,
): Omit<Match, "rule"> | null {
  for (const found of attempts) if (found !== null) return found;
  return null;
}

export const handlesBoth = (code: string): boolean =>
  /\{(?:\d+,)?64\\{0,2}\}|(?:[=(,[|<>]|-eq|-ne)\s*64\b|\{24\\{0,2}\}/.test(
    code,
  );
export const mentionsSha256 = (code: string): boolean =>
  /sha[-_]?256|object[-_ ]?format|\b0{64}\b/i.test(code);

// ---------- hex-regex ----------

const QUANTIFIER = String.raw`\\{0,2}\{{1,2}(?:\d{1,2},)?40\\{0,2}\}{1,2}`;
const HEX_CLASS = String.raw`(?:\[(?=[^\]]*(?:a-f|A-F|abcdef|ABCDEF))(?:0-9|a-f|A-F|\\{1,2}d|0123456789|abcdef|ABCDEF){2,3}\]|\[{1,2}:xdigit:\]{1,2}|\\{1,2}h|\\{1,2}p\{XDigit\})`;
const HEX_PATTERN = new RegExp(HEX_CLASS + QUANTIFIER, "g");
/** Not limited to hex digits, so what the lines around it say is not enough. */
const WORD_PATTERN = new RegExp(
  String.raw`(?:\\{1,2}w|\[(?:0-9|a-z|A-Z|\\{1,2}d){2,3}\])${QUANTIFIER}`,
  "g",
);

/** A run of 40 zeros. */
const ZERO_PATTERN = new RegExp(
  String.raw`(?:\[0\]|(?<![\w.\]-])0)${QUANTIFIER}`,
  "g",
);

const checkHexRegex: Check = (context) => {
  const { code, line, path } = context;
  const found =
    firstMatch(code, HEX_PATTERN, ({ index }) => {
      if (/0[xX]\)?\??\(?$/.test(code.slice(0, index)) || line.other) {
        return null;
      }
      if (line.ref) return "error";
      const near = context.near();
      if (near.other) return null;
      return near.ref || path.git ? "warning" : null;
    }) ??
    firstMatch(code, WORD_PATTERN, () => {
      if (line.other) return null;
      if (line.ref) return "error";
      return path.git ? "warning" : null;
    }) ??
    firstMatch(code, ZERO_PATTERN, () => {
      if (line.other) return null;
      if (line.git) return "error";
      return context.near().git || path.git ? "warning" : null;
    });
  return found !== null && context.nearHandlesBoth() ? null : found;
};

// ---------- shared by length-check and truncate ----------

const names = (code: string): string[] => code.match(/[A-Za-z_$][\w$]*/g) ?? [];

/** Whether a line has a name that means an object id, such as a column or a field. */
const namesAnId = (code: string): boolean =>
  names(code).some((name) => classifyName(name) === "id");

/** The name a value is assigned to: `const sha = `, `sha: `, `sha := `. */
function assignedKind(code: string, index: number): NameKind {
  const target =
    /(?<![\w$])([A-Za-z_$][\w$]*)["']?\s*(?::\s*[\w<>[\]|&]+\s*)?(?::=|=|:|=>)\s*[^=:;,]*$/.exec(
      code.slice(0, index),
    )?.[1];
  return target === undefined ? "other" : classifyName(target);
}

const kindOf = (expression: string | undefined): NameKind => {
  const name = expression === undefined ? null : lastName(expression);
  return name === null ? "other" : classifyName(name);
};

// ---------- length-check ----------

/** Comparisons that a 64-character id fails. `sha.length < 40` is not one: it still accepts 64. */
const REJECTS_LONGER = String.raw`(?:[!=]==?|<=|>|<>|~=|-eq|-ne|-le|-gt|\bis\b(?:\s+not\b)?)`;
const REJECTS_LONGER_REVERSED = "(?:[!=]==?|<(?![=>])|>=)";
const END_40 = String.raw`40\b(?![.%]?\w)`;
const EXPRESSION = String.raw`([\w$@.?!'"\[\]()>-]{1,80}?)`;
const LENGTH_CALL = String.raw`\b(?:len|strlen|mb_strlen|length|char_length|LENGTH|CHAR_LENGTH|LEN)\(\s*((?:[^()]|\([^()]{0,40}\)){1,80})\)`;
const LENGTH_FIELD = String.raw`\??\.(?:length|size|len|Length|count)(?:\(\))?`;

const LENGTH_COMPARISONS = [
  `${EXPRESSION}${LENGTH_FIELD}\\s*${REJECTS_LONGER}\\s*${END_40}`,
  `(?<![\\w.])40\\s*${REJECTS_LONGER_REVERSED}\\s*${EXPRESSION}${LENGTH_FIELD}(?![\\w(])`,
  `${LENGTH_CALL}\\s*(?:${REJECTS_LONGER}|=)\\s*${END_40}`,
  `(?<![\\w.])40\\s*${REJECTS_LONGER_REVERSED}\\s*${LENGTH_CALL}`,
  String.raw`\$\{#(\w+)\}["']?\s*${REJECTS_LONGER}\s*["']?${END_40}`,
  // Assertions
  `${EXPRESSION}${LENGTH_FIELD}\\)?\\.(?:toBe|toEqual|toStrictEqual|to\\.equal|to\\.eql)\\(${END_40}`,
  String.raw`${EXPRESSION}\)\.toHaveLength\(${END_40}`,
  `${LENGTH_CALL},\\s*${END_40}`,
  `(?<![\\w.])40,\\s*${LENGTH_CALL}`,
  `${EXPRESSION}${LENGTH_FIELD},\\s*${END_40}`,
  String.raw`\.Len\(\w+,\s*${EXPRESSION},\s*${END_40}`,
].map((source) => new RegExp(source, "g"));

const LENGTH_VALIDATOR =
  /\.(?:length|max|len)\(\s*40\s*[,)]|\blen=40\b|\b(?:Length|Size|StringLength|MaxLength)\((?:[^()]*\bmax\s*=\s*)?\s*40\b|\bmax_?[lL]ength["']?\s*[:]\s*40\b|\blength:\s*\{\s*(?:is|maximum):\s*40\b/g;

const LENGTH_CONSTANT =
  /(?:#\s*define\s+([A-Za-z_]\w*)\s+\(?|(?<![\w$])([A-Za-z_$][\w$]*)["']?\s*(?::\s*[\w ]+)?\s*(?::=|=(?!=)|:)\s*)40\b\s*\)?\s*[;,}]?\s*$/g;

const checkLength: Check = (context) => {
  const { code, line, path } = context;
  if (line.other) return null;
  const found = firstOf([
    ...LENGTH_COMPARISONS.map((pattern) =>
      firstMatch(code, pattern, (match) => {
        const kind = kindOf(match[1]);
        if (kind === "id") return "error";
        if (kind !== "maybe") return null;
        const near = context.near();
        return near.git && !near.other ? "warning" : null;
      }),
    ),
    firstMatch(code, LENGTH_VALIDATOR, () => {
      if (namesAnId(code)) return "error";
      const container = context.container();
      return container !== null && classifyName(container) === "id"
        ? "warning"
        : null;
    }),
    firstMatch(code, LENGTH_CONSTANT, (match) => {
      const kind = classifySizeName(match[1] ?? match[2] ?? "");
      if (kind === "other" || context.fileHandlesBoth()) return null;
      if (kind === "id") return "error";
      return context.near().git || path.git ? "warning" : null;
    }),
  ]);
  return found !== null && context.nearHandlesBoth() ? null : found;
};

// ---------- fixed-width ----------

const COLUMN =
  /\b(?:n?(?:var)?char2?|character(?:\s+varying)?|FixedString|String)\s*\(\s*40\s*\)|\bmax_length\s*=\s*40\b|\bsize:40\b/gi;
/** `limit: 40` and `length: 40` mean many things, so the line must also look like a column. */
const COLUMN_OPTION = /\b(?:limit|length)\s*(?::|=|=>)\s*40\b/g;
const COLUMN_WORD =
  /\bt\.(?:string|char|text|column)\b|\b(?:add|change)_column\b|\b(?:var)?char\s*\(|@?\bColumn\b|\btype\s*:/i;
const BUFFER =
  /\bchar\s+(\w+)\s*\[\s*(?:40|41|40\s*\+\s*1)\s*\]|\b(\w+)\s*:?\s*(?:\[4[01]\]byte|\[u8;\s*4[01]\])/g;

const checkFixedWidth: Check = (context) => {
  const { code, line } = context;
  if (line.other) return null;
  const judgeColumn = (): Level | null => {
    if (namesAnId(code)) return "error";
    // `id CHAR(40)` means nothing alone, but it does inside CREATE TABLE commits.
    const container = context.container();
    if (container === null || !evidenceIn(container).git) return null;
    return names(code).some((name) => classifyName(name) === "maybe")
      ? "warning"
      : null;
  };
  return firstOf([
    firstMatch(code, COLUMN, judgeColumn),
    COLUMN_WORD.test(code)
      ? firstMatch(code, COLUMN_OPTION, judgeColumn)
      : null,
    firstMatch(code, BUFFER, (match) => {
      const kind = classifyName(match[1] ?? match[2] ?? "");
      if (kind === "id") return "error";
      return kind === "maybe" && context.near().git ? "warning" : null;
    }),
  ]);
};

// ---------- truncate ----------

const CUTS = [
  String.raw`${EXPRESSION}\??\.(?:slice|substr|substring|Substring|take|first)\(\s*(?:0\s*,\s*)?40\s*\)`,
  String.raw`${EXPRESSION}\??\.slice\(\s*-4[01]\s*\)`,
  String.raw`${EXPRESSION}\[\s*(?:0\s*)?(?::|\.\.\.|\.\.|,\s*)\s*40\s*\]`,
  String.raw`${EXPRESSION}\[\s*-4[01]\s*:\s*\]`,
  String.raw`\b(?:mb_)?(?:substr|SUBSTR|SUBSTRING|substring)\(\s*([^(),]{1,80}),\s*[01]\s*,\s*40\s*\)`,
  String.raw`\bLEFT\(\s*([^(),]{1,80}),\s*40\s*\)`,
  String.raw`\$\{(\w+):0:40\}`,
].map((source) => new RegExp(source, "g"));

const CUT_COMMAND =
  /\bcut\s+-c\s*1?-40\b|\bhead\s+-c\s*40\b|%\.40s|%40\[0-9a-f/g;
const ABBREV_40 = /\bcore\.abbrev[=\s"',]+40\b|--abbrev[=\s"',]+40\b/gi;

const checkTruncate: Check = (context) => {
  const { code, line } = context;
  if (line.other) return null;
  return firstOf([
    firstMatch(code, ABBREV_40, () => "error"),
    ...CUTS.map((pattern) =>
      firstMatch(code, pattern, (match) => {
        const kind = kindOf(match[1]);
        if (kind === "id") return "error";
        if (kind === "text") return null;
        if (assignedKind(code, match.index) === "id") return "error";
        return kind === "maybe" && line.git ? "warning" : null;
      }),
    ),
    firstMatch(code, CUT_COMMAND, () => (line.git ? "error" : null)),
  ]);
};

// ---------- known-id ----------

const ZERO_LITERAL = /(?<![0-9A-Za-z])0{40}(?![0-9A-Za-z])/g;
const ZERO_EXPRESSION =
  /(["'])0\1(?:\s*\*\s*40\b|\.(?:repeat|to_string\(\)\.repeat)\(40\)|\.PadLeft\(40\b)|(?:[rR]epeat|str_repeat)\(\s*(["'])0\2\s*,\s*40\s*\)|%040d/g;
const EMPTY_OBJECT =
  /(?<![0-9a-f])(?:4b825dc642cb6eb9a060e54bf8d69288fbee4904|e69de29bb2d1d6434b8b29ae775ad8c2e48c5391)(?![0-9a-f])/g;
const ZERO_NAME = /z(?:ero)?_?40|null|zero|empty|blank/i;

const checkKnownId: Check = (context) => {
  const { code, line, path } = context;
  if (line.other) return null;
  const found = firstOf([
    firstMatch(code, EMPTY_OBJECT, () => "error"),
    firstMatch(code, ZERO_LITERAL, () => "error"),
    firstMatch(code, ZERO_EXPRESSION, () => {
      if (line.git || ZERO_NAME.test(code)) return "error";
      return context.near().git || path.git ? "warning" : null;
    }),
  ]);
  return found !== null && context.fileHandlesBoth() ? null : found;
};

const CHECKS: Readonly<Record<RuleId, Check>> = {
  "hex-regex": checkHexRegex,
  "length-check": checkLength,
  "fixed-width": checkFixedWidth,
  truncate: checkTruncate,
  "known-id": checkKnownId,
};

/** Runs the rules on one line and returns the clearest finding, if there is one. */
export function checkLine(
  context: LineContext,
  disabled: ReadonlySet<RuleId>,
): Match | null {
  let best: Match | null = null;
  for (const rule of RULE_IDS) {
    if (disabled.has(rule)) continue;
    const found = CHECKS[rule](context);
    if (found === null) continue;
    if (found.level === "error") return { rule, ...found };
    best ??= { rule, ...found };
  }
  return best;
}
