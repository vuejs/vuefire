import fs from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import semver, { type ReleaseType } from 'semver'
import prompts from '@posva/prompts'
import { spawn } from 'node:child_process'
import { hasReleaseChanges } from './release-changes.ts'
import {
  assertRemoteTag,
  releaseBase,
  validateRelease,
  validateVersion,
} from './release-notes.ts'

/**
 * Simple console colors
 */
const c = {
  reset: '\x1b[0m',
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  blue: (s: string) => `\x1b[34m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
  white: (s: string) => `\x1b[37m${s}\x1b[0m`,
  boldWhite: (s: string) => `\x1b[1;37m${s}\x1b[0m`,
  boldYellow: (s: string) => `\x1b[1;33m${s}\x1b[0m`,
  dimBlue: (s: string) => `\x1b[2;94m${s}\x1b[0m`,
  dimYellow: (s: string) => `\x1b[2;33m${s}\x1b[0m`,
}

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const {
  values: {
    tag: optionTag,
    dry: isDryRun,
    skipCleanCheck: skipCleanGitCheck,
    noDepsUpdate,
    noLockUpdate,
    all: skipChangeCheck,
    help: showHelp,
  },
} = parseArgs({
  options: {
    tag: { type: 'string' },
    dry: { type: 'boolean', default: false },
    skipCleanCheck: { type: 'boolean', default: false },
    noDepsUpdate: { type: 'boolean', default: false },
    noLockUpdate: { type: 'boolean', default: false },
    all: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

if (showHelp) {
  console.log(
    `
Usage: node release.ts [flags]
       node release.ts [ -h | --help ]

Flags:
  --tag               Publish under a given npm dist tag
  --dry               Dry run
  --skipCleanCheck    Skip checking if the git repo is clean
  --noDepsUpdate      Skip updating dependencies in package.json files
  --noLockUpdate      Skips updating the lock with "pnpm install"
  --all               Skip checking if the packages have changed since last release
`.trim()
  )
  process.exit(0)
}

const EXPECTED_BRANCH = 'main'
// this package will use tags like v1.0.0 while the rest will use the full package name like nuxt-vuefire@1.0.0
const MAIN_PKG_NAME = 'vuefire'
// whether the main package is at the root of the mono repo or true if this is not a mono repo
const IS_MAIN_PKG_AT_ROOT = true
// array of folders of packages to release
const PKG_FOLDERS = [
  // vuefire
  join(__dirname, '..'),
  // nuxt-vuefire
  join(__dirname, '../packages/nuxt'),
]

// files to add and commit after building a new version
const FILES_TO_COMMIT = [
  'package.json',
  'pnpm-lock.yaml',
  'CHANGELOG.md',

  'packages/nuxt/package.json',
  'packages/nuxt/CHANGELOG.md',
]

interface RunOptions {
  stdio?: 'inherit' | 'pipe'
  cwd?: string
}

interface RunResult {
  stdout: string
}

function run(
  bin: string,
  args: string[],
  opts: RunOptions = {}
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const { stdio = 'inherit', cwd } = opts

    const child = spawn(bin, args, {
      cwd,
      stdio: stdio === 'pipe' ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    })

    let stdout = ''
    let stderr = ''

    if (stdio === 'pipe') {
      child.stdout?.on('data', (data: Buffer) => {
        stdout += data.toString()
      })
      child.stderr?.on('data', (data: Buffer) => {
        stderr += data.toString()
      })
    }

    child.on('error', reject)

    child.on('close', (code) => {
      const result = { stdout: stdout.trimEnd() }
      if (code !== 0) {
        const error = new Error(
          `Command failed: ${bin} ${args.join(' ')}`
        ) as Error & {
          exitCode: number | null
        }
        error.exitCode = code
        reject(error)
      } else {
        resolve(result)
      }
    })
  })
}

const dryRun = async (bin: string, args: string[], opts: unknown = {}) =>
  console.log(c.blue(`[dry-run] ${bin} ${args.join(' ')}`), opts)

const runIfNotDry = isDryRun ? dryRun : run

const step = (...msg: string[]) => console.log(c.cyan(msg.join(' ')))

interface PackageJson {
  name: string
  version: string
  private?: boolean
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  [key: string]: any
}

interface PackageInfo {
  name: string
  path: string
  relativePath: string
  version: string
  pkg: PackageJson
  start: string
}

async function main() {
  if (!skipCleanGitCheck) {
    const isDirtyGit = !!(
      await run('git', ['status', '--porcelain'], { stdio: 'pipe' })
    ).stdout

    if (isDirtyGit) {
      console.log(c.red(`Git repo isn't clean.`))
      return
    }

    const currentBranch = (
      await run('git', ['branch', '--show-current'], { stdio: 'pipe' })
    ).stdout

    if (currentBranch !== EXPECTED_BRANCH) {
      console.log(
        c.red(
          `You should be on branch "${EXPECTED_BRANCH}" but are on "${currentBranch}"`
        )
      )
      return
    }
  } else {
    console.log(c.boldWhite(`Skipping git checks...`))
  }

  if (!skipCleanGitCheck) {
    const isOutdatedRE = new RegExp(
      `\\W${EXPECTED_BRANCH}\\W.*(?:fast-forwardable|local out of date)`,
      'i'
    )

    const isOutdatedGit = isOutdatedRE.test(
      (await run('git', ['remote', 'show', 'origin'], { stdio: 'pipe' }))
        .stdout as string
    )

    if (isOutdatedGit) {
      console.log(c.red(`Git branch is not in sync with remote`))
      return
    }
  }

  const changedPackages = await getChangedPackages(...PKG_FOLDERS)

  if (!changedPackages.length) {
    console.log(c.red(`No packages have changed since last release`))
    return
  }

  if (isDryRun) {
    console.log(`\n${c.blue(c.bold('This is a dry run'))}\n`)
  }

  let packagesToRelease = changedPackages

  // if there are more than one package, ask which ones to release
  if (packagesToRelease.length > 1) {
    // allow to select which packages
    const { pickedPackages } = await prompts({
      type: 'multiselect',
      name: 'pickedPackages',
      message: 'What packages do you want to release?',
      instructions: false,
      min: 1,
      choices: changedPackages.map((pkg) => ({
        title: pkg.name,
        value: pkg.name,
        selected: true,
      })),
    })

    packagesToRelease = changedPackages.filter((pkg) =>
      pickedPackages.includes(pkg.name)
    )
  }

  step(
    `Ready to release ${packagesToRelease.map(({ name }) => c.boldWhite(name)).join(', ')}`
  )

  const pkgWithVersions: PackageInfo[] = []
  for (const { name, path, pkg, relativePath } of packagesToRelease) {
    let { version } = pkg

    const prerelease = semver.prerelease(version)
    const preId = prerelease && prerelease[0]

    const prereleaseTypes = ['beta', 'alpha', 'rc']
    const isPrereleaseTag = !!optionTag && prereleaseTypes.includes(optionTag)

    // For prerelease tags: show prepatch/preminor/premajor with the tag, plus prerelease if already on one
    // For regular releases: show patch/minor/major, plus pre* variants if already on a prerelease
    const versionIncrements: ReleaseType[] = isPrereleaseTag
      ? [
          'prepatch',
          'preminor',
          'premajor',
          ...(preId ? (['prerelease'] as const) : []),
        ]
      : [
          'patch',
          'minor',
          'major',
          ...(preId
            ? (['prepatch', 'preminor', 'premajor', 'prerelease'] as const)
            : []),
        ]

    const { release } = await prompts({
      type: 'select',
      name: 'release',
      message: `Select release type for ${c.boldWhite(name)}`,
      choices: versionIncrements
        .map((release) => {
          // Use optionTag for prerelease increments when a prerelease tag is specified
          const identifier = isPrereleaseTag ? optionTag : (preId as string)
          const newVersion = semver.inc(version, release, identifier)
          return {
            value: newVersion,
            title: `${release}: ${name} (${newVersion})`,
          }
        })
        .concat([{ value: 'custom', title: 'custom' }]),
    })

    if (release === 'custom') {
      version = (
        await prompts({
          type: 'text',
          name: 'version',
          message: `Input custom version (${c.boldWhite(name)})`,
          initial: version,
          validate: validateVersion,
        })
      ).version
    } else {
      version = release
    }

    if (!semver.valid(version) || validateVersion(version) !== true) {
      throw new Error(`invalid target version: ${version}`)
    }

    pkgWithVersions.push({
      name,
      path,
      relativePath,
      version,
      pkg,
      // start is set later
      start: '',
    })
  }

  // put the main package first as others might depend on it
  const mainPkgIndex = packagesToRelease.findIndex(
    ({ name }) => name === MAIN_PKG_NAME
  )
  if (mainPkgIndex > 0) {
    packagesToRelease.unshift(packagesToRelease.splice(mainPkgIndex, 1)[0]!)
  }

  const { yes: isReleaseConfirmed } = await prompts({
    type: 'confirm',
    name: 'yes',
    message: `Releasing \n${pkgWithVersions
      .map(
        ({ name, version }) =>
          `  · ${c.white(name)}: ${c.boldYellow(`v${version}`)}`
      )
      .join('\n')}\nConfirm?`,
  })

  if (!isReleaseConfirmed) {
    return
  }

  step('\nUpdating versions in package.json files...')
  updateVersions(pkgWithVersions)

  if (!noLockUpdate) {
    step('\nUpdating lock...')
    await runIfNotDry(`pnpm`, ['install'])
  }

  step('\nGenerating changelogs...')
  await Promise.all(
    pkgWithVersions.map(async (pkg) => {
      step(` -> ${pkg.name} (${pkg.path})`)
      const changelogExists = fs.existsSync(join(pkg.path, 'CHANGELOG.md'))

      if (!changelogExists) {
        console.log(c.yellow(`No CHANGELOG.md found in ${pkg.name}`))
      }

      await runIfNotDry(
        `pnpm`,
        [
          'exec',
          'conventional-changelog',
          '-i',
          'CHANGELOG.md',
          '--same-file',
          '-p',
          'angular',
          '-r',
          changelogExists ? '1' : '0',
          '--commit-path',
          // in the case of a mono repo with the main package at the root
          // using `.` would add all the changes of all packages
          ...(pkg.name === MAIN_PKG_NAME && IS_MAIN_PKG_AT_ROOT
            ? [join(pkg.path, 'src'), join(pkg.path, 'package.json')]
            : ['.']),
          ...(pkg.name === MAIN_PKG_NAME && IS_MAIN_PKG_AT_ROOT
            ? []
            : ['--lerna-package', pkg.name]),
          ...(pkg.name === MAIN_PKG_NAME
            ? []
            : ['--tag-prefix', `${pkg.name}@`]),
        ],
        { cwd: pkg.path }
      )
      // NOTE: lint-staged is set up to format the markdown
      // NOTE: pnpm publish automatically copies the LICENSE file
    })
  )

  const tags = pkgWithVersions.map(({ name, version }) =>
    name === MAIN_PKG_NAME ? `v${version}` : `${name}@${version}`
  )
  let bases: string[] = []

  // Check every selected package before committing or tagging any of them,
  // and ask again after a failed check so the changelog can be fixed in place.
  // A dry run doesn't write the new manifests or changelog entries.
  for (;;) {
    const { yes: isChangelogCorrect } = await prompts({
      type: 'confirm',
      name: 'yes',
      message: 'Are the changelogs correct?',
      initial: true,
    })

    if (!isChangelogCorrect) {
      return
    }

    if (isDryRun) break
    try {
      bases = pkgWithVersions.map(({ path }, i) => {
        const entry = validateRelease(tags[i]!, path)
        assertRemoteTag(entry.base, entry.baseSha, path)
        return releaseBase(entry)
      })
      break
    } catch (error) {
      console.error(c.red((error as Error).message))
    }
  }

  // check for staged and unstaged changes
  const { stdout } = await run('git', ['diff', 'HEAD'], { stdio: 'pipe' })
  if (stdout) {
    step('\nCommitting changes...')
    await runIfNotDry('git', ['add', ...FILES_TO_COMMIT])
    await runIfNotDry('git', [
      'commit',
      '-m',
      `release: ${pkgWithVersions.map(({ name, version }) => `${name}@${version}`).join(' ')}`,
      '-m',
      bases.join('\n'),
    ])
  } else {
    console.log('No changes to commit.')
    if (!isDryRun) return
  }

  step('\nCreating tags...')
  for (const tagName of tags) {
    await runIfNotDry('git', [
      'tag',
      '-a',
      `${tagName}`,
      '-m',
      `Release ${tagName}`,
    ])
  }

  step('\nPushing to Github...')
  // NOTE: push tags one by one, GitHub silently skips push events when >3
  // tags are pushed in a single command, so CI workflows would never trigger.
  for (const tag of tags) {
    await runIfNotDry('git', ['push', 'origin', `refs/tags/${tag}`])
  }
  await runIfNotDry('git', ['push'])
}

function updateVersions(packageList: PackageInfo[]) {
  for (const { version, path, pkg, name } of packageList) {
    pkg.version = version
    if (!noDepsUpdate) {
      updateDeps(pkg, 'dependencies', packageList)
      updateDeps(pkg, 'peerDependencies', packageList)
    }
    const content = `${JSON.stringify(pkg, null, 2)}\n`
    if (isDryRun) {
      dryRun('write', [name], {
        version: pkg.version,
        dependencies: pkg.dependencies,
        peerDependencies: pkg.peerDependencies,
      })
    } else {
      fs.writeFileSync(join(path, 'package.json'), content)
    }
  }
}

function updateDeps(
  pkg: PackageJson,
  depType: 'dependencies' | 'peerDependencies',
  updatedPackages: PackageInfo[]
) {
  const deps = pkg[depType]
  if (!deps) return
  step(`Updating ${c.bold(depType)} for ${c.boldWhite(pkg.name)}...`)
  Object.keys(deps).forEach((dep) => {
    const updatedDep = updatedPackages.find((pkg) => pkg.name === dep)
    // avoid updated peer deps that are external like @vue/devtools-api
    if (dep && updatedDep && deps[dep]) {
      // skip any workspace reference, pnpm will handle it
      if (deps[dep].startsWith('workspace:')) {
        console.log(
          c.dimYellow(
            `${pkg.name} -> ${depType} -> ${dep}@${deps[dep]} (skipped)`
          )
        )
      } else {
        console.log(
          c.yellow(
            `${pkg.name} -> ${depType} -> ${dep}@>=${updatedDep.version}`
          )
        )
        deps[dep] = `>=${updatedDep.version}`
      }
    }
  })
}

/**
 * Get the last tag published for a package or null if there are no tags
 */
async function getLastTag(pkgName: string): Promise<string> {
  const pattern = pkgName === MAIN_PKG_NAME ? 'v*' : `${pkgName}@*`
  const prefix = pkgName === MAIN_PKG_NAME ? 'v' : `${pkgName}@`

  try {
    const { stdout } = await run('git', ['tag', '-l', pattern], {
      stdio: 'pipe',
    })
    const tags = (stdout as string).split('\n').filter(Boolean)

    if (tags.length === 0) {
      throw new Error('No tags found')
    }

    // Parse and sort tags by semver (highest first)
    const sortedTags = tags
      .map((tag) => ({ tag, version: semver.parse(tag.replace(prefix, '')) }))
      .filter(
        (t): t is { tag: string; version: semver.SemVer } => t.version !== null
      )
      .sort((a, b) => semver.rcompare(a.version, b.version))

    if (!sortedTags[0]) {
      throw new Error('No valid semver tags found')
    }

    return sortedTags[0].tag
  } catch (error: any) {
    console.log(
      c.dim(`Couldn't get "${c.bold(pkgName)}" last tag, using first commit...`)
    )

    if (
      error.message !== 'No tags found' &&
      error.message !== 'No valid semver tags found'
    ) {
      console.error(error)
    }
    const { stdout } = await run(
      'git',
      ['rev-list', '--max-parents=0', 'HEAD'],
      { stdio: 'pipe' }
    )
    return stdout as string
  }
}

/**
 * Get the packages that have changed. Based on `lerna changed` but without lerna.
 */
async function getChangedPackages(
  ...folders: string[]
): Promise<PackageInfo[]> {
  const pkgs = await Promise.all(
    folders.map(async (folder) => {
      if (!fs.lstatSync(folder).isDirectory()) {
        console.warn(c.dim(`Skipping "${folder}" as it is not a directory`))
        return null
      }

      const pkg: PackageJson = JSON.parse(
        fs.readFileSync(join(folder, 'package.json'), 'utf-8')
      )
      if (pkg.private) {
        console.info(c.dim(`Skipping "${pkg.name}" it's private`))
        return null
      }

      const lastTag = await getLastTag(pkg.name)

      const diff = (
        await run(
          'git',
          [
            'diff',
            '--name-only',
            '--no-relative',
            lastTag,
            '--',
            // apparently {src,package.json} doesn't work
            join(folder, 'src'),
            join(folder, 'index.js'),
            join(folder, 'package.json'),
          ],
          { stdio: 'pipe' }
        )
      ).stdout as string
      const relativePath = relative(join(__dirname, '..'), folder)

      const changedFiles = diff.split('\n').filter(Boolean)
      const manifest = join(relativePath, 'package.json').replaceAll('\\', '/')
      if (
        !skipChangeCheck &&
        changedFiles.length === 1 &&
        changedFiles[0] === manifest
      ) {
        try {
          const { stdout } = await run(
            'git',
            ['show', `${lastTag}:${manifest}`],
            {
              stdio: 'pipe',
            }
          )
          if (!hasReleaseChanges(stdout as string, pkg)) return null
        } catch {
          // A new package may have no manifest at the previous tag.
          // Keep it in the release list if we cannot compare it.
        }
      }

      if (changedFiles.length || skipChangeCheck) {
        console.log(
          c.dimBlue(
            `Found ${changedFiles.length} changed files in "${pkg.name}" since last release (${lastTag})`
          )
        )
        console.log(c.dim(`"${changedFiles.join('", "')}"`))

        return {
          path: folder,
          relativePath,
          name: pkg.name,
          version: pkg.version,
          pkg,
          start: lastTag,
        }
      } else {
        console.warn(
          c.dim(
            `Skipping "${pkg.name}" as it has no changes since last release (${lastTag})`
          )
        )
        return null
      }
    })
  )

  return pkgs.filter((p): p is PackageInfo => !!p)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
