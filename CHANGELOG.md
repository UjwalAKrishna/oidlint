# Changelog

All notable changes to this project are documented here. The format follows Keep a Changelog and the project uses Semantic Versioning.

## [1.0.0] - Unreleased

Initial release. oidlint finds code that assumes a Git object id is 40 characters long.

### Added

- rules `hex-regex`, `length-check`, `fixed-width`, `truncate` and `known-id`, with error and warning levels
- text, JSON and SARIF 2.1.0 output
- `--files-from`, `--ignore`, `--disable`, `--include-tests` and `--strict`
- `oidlint-ignore` comments
- GitHub Action with an optional SARIF file, and a pre-commit hook
