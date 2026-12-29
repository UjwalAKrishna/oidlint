/** How a language writes comments and strings. */
export type Syntax =
  "c" | "php" | "rust" | "python" | "hash" | "powershell" | "sql";

interface SyntaxRules {
  /** Starts a comment that runs to the end of the line. */
  line: readonly string[];
  /** Null when the language has no block comments. */
  block: readonly [open: string, close: string] | null;
  /** `#` only starts a comment after white space, as in `${#sha}` or `a#b`. */
  hashNeedsSpace: boolean;
  /** Quotes whose strings may span lines. */
  multiline: readonly string[];
}

const C_BLOCK = ["/*", "*/"] as const;

const SYNTAX: Readonly<Record<Syntax, SyntaxRules>> = {
  c: { line: ["//"], block: C_BLOCK, hashNeedsSpace: false, multiline: ["`"] },
  php: {
    line: ["//", "#"],
    block: C_BLOCK,
    hashNeedsSpace: true,
    multiline: [],
  },
  rust: { line: ["//"], block: C_BLOCK, hashNeedsSpace: false, multiline: [] },
  python: {
    line: ["#"],
    block: null,
    hashNeedsSpace: false,
    multiline: ['"""', "'''"],
  },
  hash: { line: ["#"], block: null, hashNeedsSpace: true, multiline: [] },
  powershell: {
    line: ["#"],
    block: ["<#", "#>"],
    hashNeedsSpace: true,
    multiline: [],
  },
  sql: { line: ["--"], block: C_BLOCK, hashNeedsSpace: false, multiline: [] },
};

const QUOTES = ['"""', "'''", '"', "'", "`"];

/**
 * Replaces comments with spaces and keeps every other character and every line break in place.
 * This is a small lexer, not a parser. A string that is not multi-line ends at the line break,
 * so a quote it misreads (in a regex literal, for example) affects only its own line.
 */
export function maskComments(source: string, syntax: Syntax): string {
  const rules = SYNTAX[syntax];
  const { length } = source;
  let masked = "";
  let copied = 0;
  let position = 0;

  const maskTo = (end: number): void => {
    masked += source.slice(copied, position);
    masked += source.slice(position, end).replace(/[^\r\n]/g, " ");
    position = end;
    copied = end;
  };
  const endOfLine = (from: number): number => {
    const index = source.indexOf("\n", from);
    return index < 0 ? length : index;
  };
  const endOf = (token: string, from: number): number => {
    const index = source.indexOf(token, from);
    return index < 0 ? length : index + token.length;
  };

  while (position < length) {
    const character = source[position];
    // Outside strings a backslash belongs to a regex literal such as /\/\/[^/]+/.
    if (character === "\\") {
      position += 2;
      continue;
    }
    if (rules.block !== null && source.startsWith(rules.block[0], position)) {
      maskTo(endOf(rules.block[1], position + rules.block[0].length));
      continue;
    }
    const comment = rules.line.find((token) =>
      source.startsWith(token, position),
    );
    if (
      comment !== undefined &&
      !(
        comment === "#" &&
        rules.hashNeedsSpace &&
        position > 0 &&
        !/\s/.test(source[position - 1] ?? "")
      )
    ) {
      maskTo(endOfLine(position));
      continue;
    }
    const quote = QUOTES.find(
      (token) =>
        source.startsWith(token, position) &&
        (token.length === 1 || rules.multiline.includes(token)),
    );
    // In Rust a single quote also starts a lifetime, which has no closing quote.
    if (
      quote === undefined ||
      (syntax === "rust" &&
        quote === "'" &&
        !/^'(?:\\.|[^\\])'/.test(source.slice(position, position + 4)))
    ) {
      position += 1;
      continue;
    }

    const spansLines = rules.multiline.includes(quote);
    const isDocstring =
      quote.length === 3 &&
      /(?:^|\n)[ \t]*$/.test(
        source.slice(Math.max(0, position - 200), position),
      );
    let end = position + quote.length;
    while (end < length && !source.startsWith(quote, end)) {
      if (source[end] === "\n" && !spansLines) break;
      end += source[end] === "\\" && source[end + 1] !== "\n" ? 2 : 1;
    }
    if (source.startsWith(quote, end)) end += quote.length;
    end = Math.min(end, length);
    if (isDocstring) maskTo(end);
    else position = end;
  }
  return masked + source.slice(copied);
}
