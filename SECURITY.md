# Security Policy

## Supported versions

Only the latest release of oidlint receives security fixes. Older versions are not patched; upgrade to the most recent release.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report vulnerabilities through GitHub private vulnerability reporting on this repository: go to the **Security** tab and choose **Report a vulnerability**. This keeps the report private between you and the maintainers until a fix is available.

Include:

- the oidlint version (`oidlint --version`) and Node.js version
- the steps or input needed to reproduce the issue
- the impact you expect

You can expect an acknowledgement within a few business days. Confirmed issues are fixed in a new release, and the advisory is published once users have had a reasonable chance to upgrade.

## Scope

oidlint reads files under the paths you give it and runs `git ls-files` to list them. It never executes the code it scans, writes no files and makes no network calls. The GitHub Action downloads the package from npm with `npx`. A file that makes a pattern run for a very long time counts as a security problem; please report it.
