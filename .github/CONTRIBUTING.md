# Contributing

Contributions are welcome and will be fully credited!

We accept contributions via Pull Requests on [GitHub](https://github.com/vuejs/vuefire).

## Setup

- Use Node 24, Java 21 (for the Firebase Emulators), and the `pnpm` version pinned in `package.json` (`corepack enable`).
- Install dependencies with `pnpm install --frozen-lockfile` (`firebase-tools` is included as a local dev dependency).
- Install Google Chrome for the Nuxt session test. Playwright launches it headlessly with a temporary profile and connects to the local Auth emulator.

## Pull Requests

Here are some guidelines to make the process smoother:

- **Add a test** - New features and bugfixes need tests. If you find it difficult to test, please tell us in the pull request and we will try to help you!
- **Document any change in behaviour** - Make sure the `README.md` and any other relevant documentation are kept up-to-date.
- **Check formatting and linting** - Run `pnpm run lint` for Prettier, `pnpm run lint:core` for ESLint on VueFire, and `pnpm -C packages/nuxt run lint` for ESLint on the Nuxt module. Both ESLint commands include tests.
- **Run tests locally** - Run `pnpm exec firebase emulators:exec --project demo-vuefire --only "auth,firestore,database,storage" "pnpm test"` to verify formatting, linting, types, builds, bundle sizes, and tests.
- **Nuxt 3** - CI also runs the Nuxt module tests on the `NUXT_VERSION` set in [`ci.yml`](workflows/ci.yml). To do the same, start from a clean checkout, build both packages with `pnpm run build` and `pnpm -C packages/nuxt run build`, switch with `pnpm --filter nuxt-vuefire add nuxt@<version> @nuxt/kit@<version> @nuxt/schema@<version>` and run `pnpm exec firebase emulators:exec --project demo-vuefire --only "auth,firestore,database,storage" "pnpm exec vitest run --project nuxt-vuefire"`. Return to Nuxt 4 with `git restore packages/nuxt/package.json pnpm-lock.yaml` and `pnpm install --frozen-lockfile`.
- **One pull request per feature** - If you want to do more than one thing, send multiple pull requests.
- **Send coherent history** - Make sure your commits message means something
- **Consider our release cycle** - We try to follow [SemVer v2.0.0](http://semver.org/). Randomly breaking public APIs is not an option.

## Release notes

The release workflow takes the GitHub release body from the matching entry in
`CHANGELOG.md` or `packages/nuxt/CHANGELOG.md`. Before tagging, check that the
manifest version and the comparison link in the heading match the tag. For a
stable release after a beta, compare with the previous stable version and include
all changes since then. Keep full commit URLs in the entries for author credits.

**Repository setup.** Before releasing, a repository administrator should
import [the release tag ruleset](rulesets/release-tags.json) under **Settings →
Rules → Rulesets** and verify it is active without bypass actors. It allows
creating release tags and prevents moving or deleting them. Committing the
JSON alone does not enable protection. GitHub ignores the target commit when
creating a release for an existing tag. The workflow checks the tag before
and after creation, but only server-side protection prevents a concurrent move.
If the final check fails, inspect the published tag and release before retrying.

At the changelog confirmation prompt in `pnpm release`, fill in any empty
sections, including dependency-only releases. The script checks all selected
packages before it creates the release commit or any tags, and asks again
after a failed check so you can fix the changelog. The comparison
tag must be reachable from HEAD and point to the same commit on `origin`.
The release commit records a `Release-Base: <release-tag> <base-tag> <base-sha>`
trailer per package. The npm job rejects a missing or changed comparison,
even if the new base is also an ancestor. A dry run skips this check because
it does not generate changelogs.

To prepare a stable release manually and push the tags separately, edit both
manifests and changelogs, then run the first command below. Use the actual
tags for the packages being released. Review the output and include it as the
last paragraph of the release commit. Run the second command on that clean
commit before pushing. Both commands are read-only.

```sh
node scripts/release-notes.ts prepare v3.4.0 nuxt-vuefire@1.3.0
node scripts/release-notes.ts check v3.4.0 nuxt-vuefire@1.3.0
```

Before publishing Nuxt VueFire, the workflow waits up to five minutes for a
compatible VueFire version on npm. If the check times out, verify that the core
has been published before rerunning the failed Nuxt VueFire job.

After npm succeeds, use **Re-run failed jobs** if a later step fails.
The `release-notes` job reads the tagged changelog, looks up contributor
handles and saves the rendered notes as a workflow artifact. The full comparison
link and credits use the exact commits recorded by the npm job. Retrying
`github-release` reuses the same artifact even if a contributor changes their
username. If the artifact has expired or was deleted, verify the release manually.
A retry accepts an existing published release only if its tag still points to
the published commit and its title, notes and prerelease status match. If they
differ, inspect the release manually. The workflow never overwrites it.

## Preview documentation versions

Use Node 24, Git with tags and the `v2` history, and `tar`. In a shallow
checkout, fetch the release tag and the legacy branch first. After a frozen
pnpm install, run the following from the repository root.

```sh
pnpm run docs:build:versions
pnpm exec vite preview --host 127.0.0.1 --outDir temp/versioned-site
```

The local preview serves Stable at `/`, Next at `/next/` and the English
VueFire 2.x archive at `/v2/`. To preview the same sites on Firebase Hosting,
use a branch starting with `docs/versioned-` in this repository. The PR
workflow checks the combined site first, then deploys the versioned build
to the preview channel. Other PRs and the live site keep the combined build.

On every platform, stop the Vite preview server before rebuilding. Run
`pnpm run docs:build:versions` and restart the server only after it succeeds.
The builder checks all three sites before replacing the output, but the path
can briefly disappear during the swap. On Windows, open files can also block
the swap with `EPERM`. If a build is interrupted, rerun the build command
to recover the previous output and finish the replacement.

If the OS has reused the interrupted build's process ID, automatic recovery
can report that a build is still running. Stop Vite and all preview builds
for this checkout and confirm no publisher is active before proceeding.
If you cannot confirm this, leave the lock in place. Otherwise, rename
`temp/versioned-site.publishing` to an unused backup name. If
`temp/versioned-site` is missing and the saved directory contains
`<pid>/previous`, move that `previous` directory back to `temp/versioned-site`.
Keep any existing output and the remaining backup files. Run the build again
before restarting Vite.

Keep shared instructions in the guide once. Wrap each differing block in
standalone `<!-- stable -->` or `<!-- next -->` and `<!-- end -->` lines
in all six languages. Keep headings and their IDs shared so version links
preserve the section. The regular build shows both blocks in source order.

The preview uses `docs/.vitepress/versions.json` for the two package pairs.
Stable reads the source of both packages from the core release tag and
checks their versions. Next reads the working tree. Each build generates
its own API reference, search indexes and Markdown exports. The legacy
build reads the pinned guides from Git without installing Vue 2 dependencies.

## Project structure

### Root

The root folder includes the VueFire library

### `packages/nuxt`

This folder includes the Nuxt module. To have proper TS support in your IDE, you might need to open this folder individually rather than opening the root folder of the VueFire project.

### `playground`

Includes a Vue 3 playground to test out with a real app.
