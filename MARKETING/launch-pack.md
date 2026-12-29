# Launch pack

Post only after the repository is public, the package is on npm and the site is deployed. Fill in every bracketed placeholder, or delete the sentence.

## One line

> Find code that assumes a Git commit id is 40 characters long.

## Hacker News

Title:

> Show HN: Oidlint – find code that assumes a Git commit id is 40 characters

First comment:

> GitHub opened SHA-256 repositories as a public preview on 1 December, and Git 3.0 is meant to make them the default for new repositories. Object ids there have 64 hex characters. A lot of code says `/^[0-9a-f]{40}$/`, `line[:40]`, `CHAR(40)` or compares with forty zeros.
>
> oidlint looks for those. The hard part is not finding a 40, it is knowing that the 40 is about a Git id. It reports a line only when a name on it or near it says so, and stays quiet for Ethereum addresses, checksums and tokens. It also skips code that already handles both lengths.
>
> I ran it on 50 public repositories and read every finding. On the 18 repositories I had not used while writing the rules, 3 of 131 findings were wrong; I fixed those and tried 14 more, where none of the 9 were. The README has the table and the known misses.
>
> It is regex based, has no runtime dependencies and makes no network calls. A clean report does not prove that your project works with SHA-256; your Git library has to support it too.
>
> [Your own reason for building it.]

## Reddit

Read each subreddit's rules on self-promotion before posting; they change.

### r/git

Title: What in your tooling assumes a 40-character commit id?

> With `git init --object-format=sha256`, ids have 64 characters. Things that break: `line[:40]` on `git ls-remote` output, `CHAR(40)` columns, pre-push hooks that compare with forty zeros, and `--abbrev=40`, which gives you a prefix instead of the full id. I wrote a small scanner for these patterns: `npx oidlint`.
>
> What else have you seen break?
>
> [repository link]

### r/devops

Title: Checking internal tooling before someone creates a SHA-256 repository

> GitHub now lets people pick SHA-256 for new repositories. Webhook consumers, deploy scripts and build databases often validate or store commit ids as exactly 40 characters. `npx oidlint` lists those places, with exit code 1 for CI and SARIF for code scanning.
>
> [repository link]

## X

1. A Git commit id has 40 characters. Except in SHA-256 repositories, where it has 64, and GitHub now has those in public preview.
2. `npx oidlint` finds the regexes, `CHAR(40)` columns, slices and forty-zero constants that will break. JS/TS, Python, Go, Ruby, Rust, Java, C#, PHP, SQL, shell and more.
3. It is quiet about Ethereum addresses, checksums and tokens, and about code that already accepts both lengths. [repository link]

## Directories and lists

Verify that each still accepts submissions.

| Place | Note |
| :-- | :-- |
| GitHub Marketplace | Through the release, see the distribution plan |
| Terminal Trove, Console.dev, LibHunt | Developer tool listings |
| `analysis-tools-dev/static-analysis` | Read its contribution guide for age and star requirements first |

## Questions to expect

- **Does Git not already warn about this?** Git handles both formats. The problem is code around Git.
- **When do I need this?** When users of your tool, or your own teams, can create SHA-256 repositories. If everything stays SHA-1, nothing breaks.
- **Does it fix the code?** No. It prints one line of advice per rule.
