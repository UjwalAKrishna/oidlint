<img src="assets/logo.svg" alt="" width="240">

# oidlint

Finds code that assumes a Git commit id is 40 characters long, before a SHA-256 repository breaks it.

```sh
npx oidlint
```

[![CI](https://img.shields.io/github/actions/workflow/status/UjwalAKrishna/oidlint/ci.yml?branch=main&label=CI)](https://github.com/UjwalAKrishna/oidlint/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/oidlint)](https://www.npmjs.com/package/oidlint)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-green)](LICENSE)

[![oidlint reporting a regex, a slice and a length check that assume 40 characters](assets/demo.gif)](assets/demo.mp4)

## Why

An object id in a SHA-1 Git repository has 40 hexadecimal characters. In a SHA-256 repository it has 64. GitHub opened SHA-256 repositories as a [public preview on 2026-12-01](https://github.com/orgs/community/discussions/214481) and says that Git 3.0 will make them the default for new repositories.

Code that hard-codes 40 then rejects, cuts or misreads valid ids. Some reports: [pre-commit#3664](https://github.com/pre-commit/pre-commit/issues/3664), [cli/cli#15304](https://github.com/cli/cli/issues/15304), [vscode#227281](https://github.com/microsoft/vscode/issues/227281).

## Quick start

Needs Node.js 22 or later. In your project:

```sh
npx oidlint
```

To try it on the sample project in this repository:

```sh
git clone https://github.com/UjwalAKrishna/oidlint.git
cd oidlint
npm ci
npm run build
node dist/cli.js examples/legacy
```

```text
examples/legacy/db/schema.sql
 ✗ 3:14    fixed-width   commit_sha CHAR(40) NOT NULL,
 ! 8:8     fixed-width   hash CHAR(40) PRIMARY KEY

examples/legacy/hooks/pre-receive
 ✗ 3:7     known-id      zero="0000000000000000000000000000000000000000"

examples/legacy/src/webhook.ts
 ✗ 1:23    hex-regex     const SHA_PATTERN = /^[0-9a-f]{40}$/;

examples/legacy/tools/refs.py
 ✗ 5:11    truncate      sha = line[:40]
 ✗ 6:8     length-check  if len(sha) != 40:

How to fix
   hex-regex     Accept both lengths, for example (?:[0-9a-f]{40}|[0-9a-f]{64}).
   length-check  Accept 40 and 64, or ask Git: git rev-parse --show-object-format.
   fixed-width   Widen it to at least 64 characters (65 for a C string).
   truncate      Split on the separator, or keep the id as Git printed it.
   known-id      Match any run of zeros (/^0+$/), or derive the id with git hash-object.

5 errors, 1 warning, 4 files scanned
```

`examples/ready` holds the same four files with both lengths handled.

## Rules

| Rule | Reports | Examples |
| :-- | :-- | :-- |
| `hex-regex` | A regex for exactly or at most 40 hex characters | `/^[0-9a-f]{40}$/`, `[0-9a-f]{7,40}`, `\h{40}` |
| `length-check` | A comparison, validator or constant that sets the length to 40 | `sha.length === 40`, `len(oid) != 40`, `SHA_LENGTH = 40` |
| `fixed-width` | A column or buffer 40 characters wide | `commit_sha CHAR(40)`, `max_length=40`, `char oid[41]` |
| `truncate` | An id cut to 40 characters | `sha.slice(0, 40)`, `line[:40]` assigned to `sha`, `git describe --abbrev=40` |
| `known-id` | The SHA-1 zero, empty-tree or empty-blob id | `"0" * 40`, `4b825dc6...` |

A line gets at most one finding.

- **error**: the line itself names a Git object id.
- **warning**: only the lines around it, the enclosing table or the file path do, or the line is in a migration directory.

### What it leaves alone

- 40-character things that are not Git ids: Ethereum addresses, checksums, tokens, key fingerprints. Without a sign that the value is a Git id there is no finding.
- Code that handles both lengths: `{40}|{64}`, `in (40, 64)`, `{40,}`, `>= 40`. For constants and known ids, a mention of SHA-256 anywhere in the file is enough.
- Pinned ids, such as `uses: actions/checkout@<40 hex characters>`. They are data.
- Comments, test files, `vendor`, `third_party`, `node_modules`, `dist`, `*.min.js` and lock files.

To silence one place, put `oidlint-ignore` in a comment on the line or on the line before.

## Usage

```text
oidlint [path...] [flags]
```

`path` is a file or directory and defaults to `.`. A file you name directly is always scanned, even if it is a test.

| Flag | Meaning |
| :-- | :-- |
| `--files-from <file>` | Also scan the paths listed in a file, one per line; `-` reads standard input |
| `--ignore <glob>` | Skip matching paths (`*`, `**`, `?`); repeatable. Quote the glob so your shell does not expand it. |
| `--disable <rule>` | Turn a rule off; repeatable |
| `--include-tests` | Also scan test files |
| `--strict` | Exit 1 on warnings too |
| `--json` | Print the JSON report and nothing else |
| `--sarif` | Print a SARIF 2.1.0 log and nothing else |
| `--no-color` | Disable colour. `NO_COLOR` does the same and wins over `FORCE_COLOR=1`. |
| `-h`, `--help` | Show help |
| `-v`, `--version` | Show the version |

```sh
npx oidlint src db --strict
git diff --name-only --diff-filter=d main | npx oidlint --files-from -
```

| Exit code | Meaning |
| :-- | :-- |
| `0` | No errors. Warnings may be present unless `--strict` is set. |
| `1` | Findings |
| `2` | Usage or runtime error, with a message on stderr |

Inside a Git work tree oidlint scans the files Git tracks or has not ignored. Elsewhere it walks the directory. Files over 1 MB, binary files and lines over 2000 characters are skipped.

Languages: JavaScript, TypeScript, Vue, Svelte, Astro, Python, Go, Ruby, Rust, Java, Kotlin, Scala, Groovy, C, C++, C#, PHP, Swift, Dart, Perl, Elixir, shell, PowerShell, SQL, Prisma, Protocol Buffers, YAML, TOML and JSON. Files without an extension, such as Git hooks, are recognised by their `#!` line.

### JSON output

```json
{
  "version": 1,
  "summary": { "files": 4, "errors": 5, "warnings": 1 },
  "findings": [
    {
      "rule": "fixed-width",
      "level": "error",
      "file": "examples/legacy/db/schema.sql",
      "line": 3,
      "column": 14,
      "text": "commit_sha CHAR(40) NOT NULL,",
      "problem": "A 64-character id does not fit in this column or buffer.",
      "fix": "Widen it to at least 64 characters (65 for a C string)."
    }
  ]
}
```

(Excerpt: one of the six findings on the sample project.)

## Integrations

### GitHub Action

```yaml
name: Object ids
on: pull_request
jobs:
  oidlint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - uses: UjwalAKrishna/oidlint@v1
```

| Input | Default | Meaning |
| :-- | :-- | :-- |
| `path` | `.` | File or directory to scan |
| `args` | empty | Extra flags separated by spaces, for example `--strict --ignore docs/**`. Quotes are not interpreted. |
| `sarif` | empty | Also write a SARIF log to this file |
| `version` | `latest` | oidlint version or dist-tag to run from npm |

To show findings in code scanning, write the SARIF log and upload it. Give the job the `security-events: write` permission:

```yaml
      - uses: UjwalAKrishna/oidlint@v1
        with:
          sarif: oidlint.sarif
      - uses: github/codeql-action/upload-sarif@v4
        if: always()
        with:
          sarif_file: oidlint.sarif
          category: oidlint
```

### pre-commit

```yaml
repos:
  - repo: https://github.com/UjwalAKrishna/oidlint
    rev: v1.0.0
    hooks:
      - id: oidlint
```

The hook checks the whole repository, not only staged files.

## How accurate it is

Measured on 2026-12-28 with shallow clones of public repositories. Every finding was read by hand and counted as wrong when the value is not a Git object id.

| Step | Repositories | Findings | Wrong |
| :-- | --: | --: | --: |
| Used while writing the rules | 18 | 59 | 0 |
| New repositories, rules unchanged | 18 | 131 | 3 |
| New repositories, after fixing those 3 | 14 | 9 | 0 |

- The three wrong ones were a base64 string cut to 40 characters (Argo CD), a pattern for old GitHub tokens (Homebrew) and a Mercurial id (Phabricator). All three have been fixed. A further 24 of the 131 were in git-lfs test scripts under `t/`, a directory that is now treated as tests.
- With the current rules the 50 repositories give 193 findings in 38,618 files. 23 of the 50 have none, among them Rails, Django, Flask, Express and web3.js.
- 11 of the 193 are old Gitea migrations that a later migration already widens. They are reported as warnings because oidlint does not follow migrations.
- "Correct" means that the code assumes 40 characters. It does not mean that the project has a bug today: a tool that only ever sees SHA-1 repositories is reported too.
- It misses things on purpose. In dependabot-core, four uses of `version.match?(/^[0-9a-f]{40}$/)` are not reported, because nothing near them mentions Git.

## Limitations

- Matching uses regular expressions and a small lexer, not a parser. Values are recognised by their names, so `sha`, `oid` and `commitId` are seen and `x` is not.
- 20-byte binary ids (`[20]byte`, `BINARY(20)`) are not checked.
- `line[41:]` and other offsets that follow from a 40-character id are not reported, only the cut itself.
- A clean report does not prove that a project works with SHA-256 repositories. Your Git library must support them too. Test with `git init --object-format=sha256`.
- It reports and explains. It does not change code.

oidlint makes no network calls and does not run the code it scans.

## Deploy the site

The landing page in `website/` is static and has no build step. `wrangler.toml` configures the Cloudflare Pages project `oidlint`.

```sh
npx wrangler login
npx wrangler pages project create oidlint --production-branch main
npx wrangler pages deploy website --project-name oidlint
```

Static files are cached for 30 days; when you change one, raise its `?v=` number in `website/index.html` or `website/app.js`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). A line that oidlint gets wrong is the most useful bug report. Security reports: [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE)
