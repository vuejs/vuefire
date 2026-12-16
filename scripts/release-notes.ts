import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const headings = new Map([
  ['Security', '🔒'],
  ['Features', '🚀'],
  ['Bug Fixes', '🐞'],
  ['Performance Improvements', '🏎'],
])

const versionPattern =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(alpha|beta|rc)\.(?:0|[1-9]\d*))?$/

// The workflow runs before dependencies are installed. Match semver's numeric limits here.
function matchVersion(version: string) {
  const match = versionPattern.exec(version)
  if (!match || version.length > 256) return null
  const core = version.split('-')[0]!
  return core.split('.').every((part) => Number.isSafeInteger(Number(part)))
    ? match
    : null
}

export function validateVersion(version: string) {
  return (
    !!matchVersion(version) || 'Use X.Y.Z or X.Y.Z-alpha.N, -beta.N or -rc.N'
  )
}

export function resolveTag(tag: string) {
  const prefix = tag.startsWith('v') ? 'v' : 'nuxt-vuefire@'
  const version = tag.slice(prefix.length)
  const match = matchVersion(version)
  if (!tag.startsWith(prefix) || !match)
    throw new Error(`Unsupported release tag: ${tag}`)
  const npmTag = match[1] ?? 'latest'
  return {
    path: prefix === 'v' ? '.' : 'packages/nuxt',
    name: prefix === 'v' ? 'vuefire' : 'nuxt-vuefire',
    version,
    npmTag,
  }
}

// Use the range chosen in the changelog, even when a beta is the closest tag.
function contributors(range: string, tag: string) {
  const rows = execFileSync(
    'gh',
    [
      'api',
      '--paginate',
      `repos/vuejs/vuefire/compare/${range}?per_page=100`,
      '--jq',
      '.commits[] | select(.author.type == "User") | [.sha, .author.login] | @tsv',
    ],
    { encoding: 'utf8' }
  )
  const authors = new Map<string, string>()
  for (const row of rows.trim().split('\n')) {
    const [sha, login] = row.trim().split('\t')
    if (login && !['posva', 'Tkkg1994'].includes(login)) authors.set(sha, login)
  }
  return { authors, credits: packageCredits(range, authors, tag) }
}

// Include documentation and test contributors even without a changelog bullet.
export function packageCredits(
  range: string,
  authors: Map<string, string>,
  tag: string,
  cwd = process.cwd()
) {
  const [base, head] = range.split('...')
  const paths = tag.startsWith('v')
    ? [
        'src',
        'tests',
        'package.json',
        'docs/guide',
        'docs/cookbook',
        ':(glob)docs/*/guide/**',
        ':(glob)docs/*/cookbook/**',
      ]
    : ['packages/nuxt', 'docs/nuxt', ':(glob)docs/*/nuxt/**']
  const commits = execFileSync(
    'git',
    ['log', '--format=%H', `${base}..${head}`, '--', ...paths],
    { encoding: 'utf8', cwd }
  )
  const credits = new Set<string>()
  for (const sha of commits.trim().split(/\r?\n/)) {
    const login = authors.get(sha)
    if (login) credits.add(login)
  }
  return credits
}

function mentions(line: string, login: string) {
  return new RegExp(`@${login}(?![a-z0-9-])`, 'i').test(line)
}

export function parseChangelog(tag: string, changelog: string) {
  const { version, name, npmTag } = resolveTag(tag)
  const compare = 'https://github.com/vuejs/vuefire/compare/'
  const sections = changelog.replace(/\r\n/g, '\n').split(/(?=^#{1,2} \[)/m)
  const section = sections.find(
    (s) => s.startsWith(`# [${version}](`) || s.startsWith(`## [${version}](`)
  )
  if (!section) throw new Error(`Missing changelog section for ${tag}`)
  const [header, ...lines] = section.trim().split('\n')
  const url = header.match(/\]\(([^)]+)\)/)?.[1]
  const range = url?.slice(compare.length)
  const base = range?.split('...')[0]
  if (
    !url?.startsWith(compare) ||
    !range ||
    !base ||
    range !== `${base}...${tag}` ||
    base === tag
  ) {
    throw new Error(`Invalid changelog entry for ${tag}`)
  }
  if (!lines.join('').trim()) {
    throw new Error(`Add release notes to the empty changelog entry for ${tag}`)
  }
  const previous = resolveTag(base)
  if (previous.name !== name)
    throw new Error(`Wrong package in comparison for ${tag}`)
  if (npmTag === 'latest' && previous.npmTag !== 'latest') {
    throw new Error(
      `Compare ${tag} with the previous stable release instead of ${base}`
    )
  }

  return { lines, url, range, base, tag }
}

export function releaseNotes(
  { lines, url, range, tag }: ReturnType<typeof parseChangelog>,
  getAuthors = contributors
) {
  const { authors, credits } = getAuthors(range, tag)
  const body = lines
    .map((line) => {
      if (line.startsWith('### ')) {
        const title = line.slice(4)
        const emoji = headings.get(title)
        if (emoji) return `### ${emoji} ${title}`
      }
      if (!/^[-*] /.test(line)) return line
      const handles = new Set<string>()
      for (const [, sha] of line.matchAll(
        /github\.com\/vuejs\/vuefire\/commit\/([a-f0-9]{40})\)/g
      )) {
        const login = authors.get(sha)
        if (login) {
          credits.add(login)
          if (!mentions(line, login)) handles.add(`@${login}`)
        }
      }
      return handles.size ? `${line} by ${[...handles].join(', ')}` : line
    })
    .join('\n')
    .trim()

  const thanks = [...credits]
    .sort()
    .filter(
      (login) =>
        !lines.some(
          (line) => line.startsWith('Thanks ') && mentions(line, login)
        )
    )
    .map((login) => `@${login}`)
  const credit = thanks.length
    ? `Thanks to ${thanks.join(', ')} for their contributions.\n\n`
    : ''
  return `${body}\n\n${credit}**Full changelog:** ${url}`
}

export function assertRemoteTag(
  tag: string,
  expected: string,
  cwd = process.cwd()
) {
  const ref = `refs/tags/${tag}`
  const rows = execFileSync(
    'git',
    ['ls-remote', '--tags', 'origin', ref, ref + '^{}'],
    { cwd, encoding: 'utf8' }
  )
  const refs = new Map(
    rows
      .trim()
      .split('\n')
      .map((row) => {
        const [sha, name] = row.trim().split('\t')
        return [name, sha] as const
      })
  )
  // An annotated tag points at a tag object. Compare the underlying commit.
  const remote = refs.get(ref + '^{}') || refs.get(ref)
  if (remote !== expected)
    throw new Error(
      `Expected ${tag} at ${expected} on origin, found ${remote || 'no tag'}`
    )
}

function readEntry(tag: string, path: string) {
  const { name, version } = resolveTag(tag)
  const pkg = JSON.parse(readFileSync(`${path}/package.json`, 'utf8'))
  if (pkg.name !== name || pkg.version !== version) {
    throw new Error(`Tag ${tag} does not match ${pkg.name}@${pkg.version}`)
  }
  return parseChangelog(tag, readFileSync(`${path}/CHANGELOG.md`, 'utf8'))
}

function commit(ref: string, cwd: string) {
  return execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
    cwd,
    encoding: 'utf8',
  }).trim()
}

export function validateRelease(tag: string, path = resolveTag(tag).path) {
  const entry = readEntry(tag, path)
  const base = execFileSync(
    'git',
    ['tag', '--list', '--merged', 'HEAD', entry.base],
    {
      cwd: path,
      encoding: 'utf8',
    }
  ).trim()
  if (base !== entry.base) {
    throw new Error(
      `Comparison tag ${entry.base} is missing from the history of ${tag}`
    )
  }
  const baseSha = commit(`refs/tags/${entry.base}`, path)
  return { ...entry, baseSha }
}

// A combined release has one trailer per package, even if both bases share a commit.
export function releaseBase({
  tag,
  base,
  baseSha,
}: ReturnType<typeof validateRelease>) {
  return `Release-Base: ${tag} ${base} ${baseSha}`
}

export function prepareRelease(tag: string, path = resolveTag(tag).path) {
  const entry = validateRelease(tag, path)
  assertRemoteTag(entry.base, entry.baseSha, path)
  return releaseBase(entry)
}

export function confirmedRelease(tag: string, path = resolveTag(tag).path) {
  const entry = validateRelease(tag, path)
  const trailers = execFileSync(
    'git',
    ['show', '-s', '--format=%(trailers:key=Release-Base)', 'HEAD'],
    { cwd: path, encoding: 'utf8' }
  )
    .split(/\r?\n/)
    .filter((line) => line.startsWith(`Release-Base: ${tag} `))
  if (trailers.length !== 1 || trailers[0] !== releaseBase(entry)) {
    throw new Error(
      `Expected the confirmed comparison in the release commit: ${releaseBase(entry)}`
    )
  }
  return entry
}

// A retry must use the same two commits even if the comparison tag has moved.
export function publishedEntry(
  tag: string,
  baseSha: string,
  releaseSha: string,
  path = resolveTag(tag).path
) {
  if (
    ![baseSha, releaseSha].every((sha) => /^[0-9a-f]{40}$/.test(sha)) ||
    commit('HEAD', path) !== releaseSha
  ) {
    throw new Error('Expected the exact commits from the npm job')
  }
  const entry = readEntry(tag, path)
  const range = `${baseSha}...${releaseSha}`
  return { ...entry, range, url: entry.url.replace(entry.range, range) }
}

// Never look up contributor logins again when retrying a failed write.
export function savedNotes(
  file: string,
  entry: ReturnType<typeof parseChangelog>
) {
  const notes = readFileSync(file, 'utf8').trimEnd()
  if (!notes.endsWith(`\n\n**Full changelog:** ${entry.url}`))
    throw new Error(
      `Expected saved release notes for ${entry.tag} at ${entry.range}`
    )
  return notes
}

// A previous attempt may have created the release before losing its response.
export async function hasMatchingRelease(
  tag: string,
  notes: string,
  request = fetch
) {
  const { npmTag } = resolveTag(tag)
  if (!notes.trim()) throw new Error('Empty GitHub release notes')
  const response = await request(
    `https://api.github.com/repos/vuejs/vuefire/releases/tags/${encodeURIComponent(tag)}`,
    {
      headers: { Authorization: `Bearer ${process.env.GH_TOKEN}` },
      signal: AbortSignal.timeout(15000),
    }
  )
  if (response.status === 404) return false
  if (!response.ok)
    throw new Error(`GitHub release lookup failed: HTTP ${response.status}`)
  const existing = await response.json()
  if (
    existing.tag_name !== tag ||
    existing.name !== tag ||
    existing.draft !== false ||
    existing.prerelease !== (npmTag !== 'latest') ||
    existing.body?.replace(/\r\n/g, '\n').trimEnd() !== notes.trimEnd()
  ) {
    throw new Error(
      `Existing GitHub release for ${tag} differs from the expected release`
    )
  }
  return true
}

function createRelease(tag: string, releaseSha: string, notes: string) {
  const { npmTag } = resolveTag(tag)
  execFileSync(
    'gh',
    [
      'release',
      'create',
      tag,
      '--repo',
      'vuejs/vuefire',
      '--verify-tag',
      '--target',
      releaseSha,
      '--title',
      tag,
      '--notes-file',
      '-',
      ...(npmTag === 'latest' ? [] : ['--prerelease']),
    ],
    { input: notes, stdio: ['pipe', 'inherit', 'inherit'] }
  )
}

export async function publishRelease(
  tag: string,
  releaseSha: string,
  notes: string,
  {
    lookup = hasMatchingRelease,
    check = assertRemoteTag,
    create = createRelease,
  } = {}
) {
  const exists = await lookup(tag, notes)
  check(tag, releaseSha)
  if (exists) {
    console.log(`Verified existing GitHub release for ${tag}`)
    return
  }
  // GitHub ignores --target for existing tags. Check even if the CLI lost
  // the response, keeping both errors if the tag also changed.
  try {
    create(tag, releaseSha, notes)
  } catch (error) {
    try {
      check(tag, releaseSha)
    } catch (tagError) {
      throw new AggregateError(
        [error, tagError],
        `Check the release and tag for ${tag}`
      )
    }
    throw error
  }
  check(tag, releaseSha)
}

async function main() {
  const command = process.argv[2]
  if (command === 'prepare' || command === 'check') {
    const tags = process.argv.slice(3)
    if (!tags.length) throw new Error('Specify the release tags')
    if (
      command === 'check' &&
      execFileSync('git', ['diff', '--name-only', 'HEAD']).length
    )
      throw new Error('Check the release on a clean commit')
    const trailers = tags.map((tag) => {
      if (command === 'prepare') return prepareRelease(tag)
      const entry = confirmedRelease(tag)
      assertRemoteTag(entry.base, entry.baseSha)
      return releaseBase(entry)
    })
    console.log(trailers.join('\n'))
    return
  }
  const tag = process.env.GITHUB_REF_NAME!
  const { path, npmTag } = resolveTag(tag)
  if (command === 'validate') {
    const { baseSha } = confirmedRelease(tag, path)
    const releaseSha = commit('HEAD', path)
    appendFileSync(
      process.env.GITHUB_OUTPUT!,
      `path=${path}\nnpm_tag=${npmTag}\nbase_sha=${baseSha}\nrelease_sha=${releaseSha}\n`
    )
  } else if (command === 'render' || command === 'publish') {
    const releaseSha = process.env.RELEASE_SHA!
    const entry = publishedEntry(tag, process.env.BASE_SHA!, releaseSha)
    if (command === 'render') {
      console.log(releaseNotes(entry))
    } else {
      const notes = savedNotes(process.env.NOTES_FILE!, entry)
      await publishRelease(tag, releaseSha, notes)
    }
  } else {
    throw new Error('Expected prepare, check, validate, render or publish')
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
