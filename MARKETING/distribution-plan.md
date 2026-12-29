# Distribution plan

Work through the steps in order. Items marked "verify" depend on a third party and were not tested.

## Repository metadata

Description:

> Find code that assumes a Git commit id is 40 characters long, before a SHA-256 repository breaks it. CLI, SARIF, GitHub Action.

Topics: `git`, `sha256`, `sha1`, `linter`, `static-analysis`, `sarif`, `cli`, `github-actions`, `pre-commit-hook`, `developer-tools`, `nodejs`, `typescript`

## 1. Make the repository public

Do this before the first release. `release.yml` publishes with `--provenance`, which needs a public repository, and so does the GitHub Marketplace.

- [ ] Check the history for anything that should not be public
- [ ] Settings > General > Change visibility
- [ ] Enable private vulnerability reporting (SECURITY.md points to it)

## 2. npm

The npm name `oidlint` returned "not found" on 2026-12-28.

- [ ] `npm view oidlint` still returns "not found"
- [ ] GitHub: Settings > Environments, create `npm`, and add a short-lived npm token as the secret `NPM_TOKEN` in it. `release.yml` uses the token when it is there and trusted publishing when it is not.
- [ ] After the first publish: npmjs.com > package settings > trusted publisher: owner `UjwalAKrishna`, repository `oidlint`, workflow `release.yml`, environment `npm`. Then delete the secret and revoke the token.

## 3. Release v1.0.0

- [ ] Set the date in `CHANGELOG.md`
- [ ] Open a release branch from `develop` and merge it into `main` through a pull request
- [ ] Tag `main`: `git tag v1.0.0 && git push origin v1.0.0`
- [ ] Watch `release.yml`: it publishes to npm, creates the GitHub Release and moves the `v1` tag
- [ ] In an empty directory, run `npx oidlint --version`

## 4. GitHub Actions Marketplace

- [ ] Edit the `v1.0.0` release and tick "Publish this Action to the GitHub Marketplace"
- [ ] Categories: Code quality; Continuous integration
- [ ] Check that GitHub accepts the action name `oidlint` (verify: names must be unique)
- [ ] Run both workflows from the README in a public test repository. The SARIF upload has not been tested against code scanning.

## 5. Cloudflare Pages

- [ ] Deploy from `main` with the commands in the README
- [ ] Check that the assigned address is `https://oidlint.pages.dev`. If Cloudflare adds a suffix, replace the URL in `website/`, `package.json`, `scripts/demo/capture.mjs` and these documents, and record the demo again
- [ ] Open the site and check the video, the replay and the copy buttons

## 6. Social preview

- [ ] Settings > General > Social preview, upload `assets/og-preview.png`

## 7. Fix something real first

The best introduction is a merged fix. The scans behind the README found assumptions in well-known open-source projects.

- [ ] Pick two or three projects whose maintainers have said that they want SHA-256 support
- [ ] Read their contribution guide, reproduce the failure with `git init --object-format=sha256`, and send a small tested fix. Do not open issues that only paste a report.

## 8. Announce

Use `launch-pack.md` only after steps 1 to 5, so that every command and link works.
