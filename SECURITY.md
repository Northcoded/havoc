# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for security problems.

Report it privately through GitHub instead: on this repository, open the **Security** tab and choose **Report a vulnerability** ([direct link](https://github.com/Northcoded/havoc/security/advisories/new)). Only the maintainer can see it.

Please include:

- what you found and where (file, page or request)
- how to reproduce it
- what an attacker could do with it
- the version you tested (the commit, or the `sha-` image tag)

You'll get an acknowledgement within a week. Havoc is maintained by one person in their spare time, so fixes may take a little longer, but you'll be kept up to date and credited in the fix unless you'd rather not be.

## Supported versions

Havoc has no versioned releases yet. Security fixes go to `main` and to the `ghcr.io/northcoded/havoc:latest` image. Please test against the latest `main` before reporting.

## Scope

In scope:

- the static server (`scripts/serve.mjs`), such as path traversal or serving files outside `public/`
- the container image and the published `compose.yaml` defaults
- the pages in `public/`, such as script injection through page content or imported images
- opening other sites (`scripts/open-page.mjs`, when `HAVOC_PROXY=1`): reaching a private or local address, getting a fetched page's script to run, or passing anything but pictures, stylesheets and fonts through `/open/asset`
- anything that sends data off the user's device without their knowledge

Out of scope:

- Havoc has no authentication by design; "anyone on my network can open it" is expected. See [docs/privacy.md](docs/privacy.md#if-you-open-it-to-the-internet).
- Denial of service by asking the browser to simulate a lot (it's a physics toy; it will use your CPU).
- Code in `public/plugins/`, which belongs to a separate app and isn't loaded by the playground.

## What Havoc does to keep you safe

- The server serves only `public/`, answers only GET and HEAD, and writes nothing to disk.
- The container runs as a non-root user, read-only, with no Linux capabilities and no privilege escalation, and the compose file binds to localhost by default.
- The site loads nothing from other servers and sends no telemetry.
- No secrets live in this repository. CI uses only GitHub's built-in `GITHUB_TOKEN` to publish the image.
