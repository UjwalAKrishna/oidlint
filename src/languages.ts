import type { Syntax } from "./lexer.ts";

const SYNTAX_BY_EXTENSION: Readonly<Record<Syntax, string>> = {
  c: "js jsx mjs cjs ts tsx mts cts vue svelte astro go java kt kts scala groovy gradle c h cc cpp cxx hpp hh cs swift dart prisma proto json jsonc json5",
  php: "php",
  rust: "rs",
  python: "py pyi",
  hash: "rb rake sh bash zsh ksh pl pm ex exs yml yaml toml",
  powershell: "ps1 psm1",
  sql: "sql",
};

const EXTENSIONS = new Map<string, Syntax>(
  Object.entries(SYNTAX_BY_EXTENSION).flatMap(([syntax, extensions]) =>
    extensions
      .split(" ")
      .map((extension): [string, Syntax] => [extension, syntax as Syntax]),
  ),
);

const INTERPRETERS: readonly (readonly [RegExp, Syntax])[] = [
  [/\b(?:node|deno|bun|tsx)\b/, "c"],
  [/\bphp\b/, "php"],
  [/\bpython[\d.]*\b/, "python"],
  [/\b(?:ba|z|k|da)?sh\b|\bruby\b|\bperl\b|\belixir\b/, "hash"],
  [/\bpwsh\b/, "powershell"],
];

const baseName = (file: string): string =>
  file.slice(file.lastIndexOf("/") + 1);

function extensionOf(file: string): string | null {
  const name = baseName(file);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : null;
}

/** Whether a file may hold code this tool reads. Decided by name, before the file is opened. */
export function mayBeCode(file: string): boolean {
  const extension = extensionOf(file);
  return extension === null || EXTENSIONS.has(extension);
}

/** The comment syntax of a file, or null when it is not in a supported language. */
export function syntaxOf(file: string, source: string): Syntax | null {
  const extension = extensionOf(file);
  if (extension !== null) return EXTENSIONS.get(extension) ?? null;
  // Git hooks and scripts often have no extension.
  const firstLine = source.slice(0, 200).split("\n", 1)[0] ?? "";
  if (!firstLine.startsWith("#!")) return null;
  return INTERPRETERS.find(([pattern]) => pattern.test(firstLine))?.[1] ?? null;
}

const LOCK_FILE =
  /(?:^|\/)(?:package-lock|npm-shrinkwrap|composer\.lock|pnpm-lock|bun\.lock)\b[^/]*$/;
const VENDORED =
  /(?:^|\/)(?:node_modules|vendor|third[_-]party|dist)\/|\.min\.[cm]?js$/;

/** Copied or generated code, which is not where a fix belongs. */
export const isVendored = (file: string): boolean =>
  VENDORED.test(file) || LOCK_FILE.test(file);

const TEST_DIRECTORY =
  /(?:^|\/)(?:tests?|t|__tests__|specs?|__mocks__|mocks?|__snapshots__|fixtures?|__fixtures__|testdata|test[-_](?:data|fixtures|helpers|utils?)|e2e|integration[-_]tests?|testing)\//i;
const TEST_FILE =
  /(?:[._-](?:test|tests|spec|e2e)\.[^/.]+|(?:^|\/)(?:test[-_.][^/]*|tests?\.[^/.]+|conftest\.py)|[a-z0-9]Tests?\.(?:java|kt|cs|swift|scala|groovy|php))$/;

export const isTest = (file: string): boolean =>
  TEST_DIRECTORY.test(file) || TEST_FILE.test(file);
