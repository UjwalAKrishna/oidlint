# oidlint: product specification

## 1. Problem and scope
Object ids in a SHA-1 Git repository are 40 hexadecimal characters. In a SHA-256 repository they are 64. GitHub opened
SHA-256 repositories as a public preview on 2026-12-01 and its announcement says Git 3.0 makes them the default for new
repositories (<https://github.com/orgs/community/discussions/214481>). Code that hard-codes 40 then rejects, truncates or
misreads valid ids. Real reports: pre-commit#3664, cli/cli#15304, microsoft/vscode#227281, gitui#2800.

One sharp problem: **list the places in a codebase that assume a 40-character object id, and fail CI when there are any.**

A wrong finding costs more than a missed one. A pattern is reported only when something next to it says that the value is
a Git object id.

Out of scope: automatic fixes, 20-byte binary ids, checking whether a dependency or Git library supports SHA-256, a config
file, a baseline file, plugins, network access.

## 2. Stack
- TypeScript compiled with `tsc` to ESM in `dist/`. Node `>=22`. **Zero runtime dependencies.**
- Dev dependencies only: `typescript`, `@types/node`, `@biomejs/biome`.
- Tests: `node:test` against the TypeScript sources through Node's type stripping (erasable syntax only).
- npm scripts: `lint`, `typecheck`, `build`, `test`.

## 3. CLI contract
`oidlint [path...] [flags]`; `path` is a file or directory and defaults to `.`.

| Flag | Meaning |
| :-- | :-- |
| `--files-from <file>` | Also scan the paths listed in a file, one per line. `-` reads standard input. |
| `--ignore <glob>` | Repeatable. Skip matching paths (`*`, `**`, `?`). |
| `--disable <rule>` | Repeatable. Turn a rule off. An unknown rule is a usage error. |
| `--include-tests` | Also scan test files, which are skipped by default. |
| `--strict` | Exit 1 on warnings too. |
| `--json` | Print the JSON report, nothing else. |
| `--sarif` | Print a SARIF 2.1.0 log, nothing else. Not together with `--json`. |
| `--no-color` | Disable colour. `NO_COLOR` and a non-TTY stdout do the same; `FORCE_COLOR=1` forces it; `NO_COLOR` wins. |
| `-h, --help`, `-v, --version` | Usual meaning. |

Exit codes: `0` no errors, `1` findings, `2` usage or runtime error (message on stderr).

A comment containing `oidlint-ignore` silences its own line and the next one.

## 4. Rules

| Rule | Reports | Example |
| :-- | :-- | :-- |
| `hex-regex` | A regex for exactly or at most 40 hex characters | `/^[0-9a-f]{40}$/`, `[0-9a-f]{7,40}` |
| `length-check` | A length comparison, validator or length constant of 40 | `sha.length === 40`, `len(oid) != 40`, `SHA_LENGTH = 40` |
| `fixed-width` | A column or buffer 40 characters wide | `commit_sha CHAR(40)`, `max_length=40`, `char oid[41]` |
| `truncate` | An id cut to 40 characters | `sha.slice(0, 40)`, `sha[:40]`, `cut -c1-40`, `--abbrev=40` |
| `known-id` | A SHA-1 zero id, empty-tree id or empty-blob id | `"0" * 40`, `4b825dc6...` |

### Levels
- `error`: the line itself names a Git object id.
- `warning`: only the lines around it, the enclosing table or the file path do, or the line is a database migration.
- Nothing is reported without such evidence, or when the line points to something else that is 40 characters long
  (Ethereum address, file checksum, API token, key fingerprint).

### Code that already handles both lengths
Not reported: a pattern with a 64-character counterpart beside it (`{40}|{64}`, `in (40, 64)`), open ranges (`{40,}`) and
comparisons that also accept 64 (`>= 40`). For constants and known ids the counterpart may be anywhere in the file.

At most one finding per line.

## 5. File discovery
Inside a git work tree: `git ls-files --cached --others --exclude-standard`. Elsewhere: walk the directory. Always skipped
unless named directly on the command line: `node_modules`, `vendor`, `third_party`, `dist`, `*.min.js`, lock files and,
without `--include-tests`, test files. Files over 1 MB, binary files and lines over 2000 characters are skipped.
Text in comments is not matched.

Languages: JavaScript and TypeScript (with Vue, Svelte, Astro), Python, Go, Ruby, Rust, Java, Kotlin, Scala, Groovy, C,
C++, C#, PHP, Swift, Dart, Perl, Elixir, shell, PowerShell, SQL, Prisma, Protocol Buffers, YAML, TOML, JSON. A file without
an extension is scanned when its first line is a `#!` for one of these.

## 6. GitHub Action
Composite `action.yml`. Inputs `path`, `args`, `version`, and `sarif` (file to write a SARIF log to, for
`github/codeql-action/upload-sarif`). Inputs reach the shell through the environment only.

## 7. Test plan
- Unit tests per rule: lines that must be reported, and look-alikes that must not be.
- Lexer, discovery, report and SARIF tests; CLI tests that spawn the process and check output and exit codes.
- Measurement on shallow clones of public repositories, every finding read by hand, counts published in the README.
- CI: Linux, macOS and Windows; packed tarball installed and run; the Action run from the packed tarball.
