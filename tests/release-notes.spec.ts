// @vitest-environment node
import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import {
  assertRemoteTag,
  confirmedRelease,
  hasMatchingRelease,
  packageCredits,
  parseChangelog,
  publishedEntry,
  publishRelease,
  releaseBase,
  releaseNotes,
  resolveTag,
  savedNotes,
  validateRelease,
  validateVersion,
} from '../scripts/release-notes'

const noAuthors = () => ({
  authors: new Map<string, string>(),
  credits: new Set<string>(),
})
const compare = 'https://github.com/vuejs/vuefire/compare/'
const header = `## [3.4.1](${compare}v3.4.0...v3.4.1)`

it.each(['v3.4.0', 'nuxt-vuefire@1.3.0-beta.0'])(
  'reconciles an existing release for %s without overwriting it',
  async (tag) => {
    const notes = 'Changes\n\n**Full changelog:** ' + compare + 'base...head'
    const release = {
      tag_name: tag,
      name: tag,
      body: notes.replaceAll('\n', '\r\n') + '\r\n',
      draft: false,
      prerelease: tag.includes('-beta'),
    }
    const check = (changes = {}) =>
      hasMatchingRelease(tag, notes, async () =>
        Response.json({ ...release, ...changes })
      )
    expect(await check()).toBe(true)
    for (const changes of [
      { tag_name: 'v1.0.0' },
      { name: 'Other' },
      { draft: true },
      { prerelease: !release.prerelease },
      { body: null },
      { body: notes.replace('base...head', 'other...head') },
    ]) {
      await expect(check(changes)).rejects.toThrow('differs')
    }
  }
)

it('checks the release tag before and after creation and never rewrites a release', async () => {
  const tag = 'v3.4.1'
  const sha = 'a'.repeat(40)
  let remote = 'b'.repeat(40)
  const check = (name: string, expected: string) => {
    expect(name).toBe(tag)
    if (remote !== expected) throw new Error('Tag moved')
  }
  const create = vi.fn(() => {
    remote = 'c'.repeat(40)
  })
  const publish = (exists: boolean) =>
    publishRelease(tag, sha, 'Notes', {
      lookup: async () => exists,
      check,
      create,
    })
  await expect(publish(false)).rejects.toThrow('Tag moved')
  expect(create).not.toHaveBeenCalled()
  remote = sha
  await expect(publish(false)).rejects.toThrow('Tag moved')
  expect(create).toHaveBeenCalledExactlyOnceWith(tag, sha, 'Notes')
  await expect(publish(true)).rejects.toThrow('Tag moved')
  remote = sha
  await publish(true)
  expect(create).toHaveBeenCalledTimes(1)
})

it('rechecks the tag even if the create response was lost', async () => {
  const lost = new Error('Lost response')
  const moved = new Error('Tag moved')
  const check = vi.fn()
  const publish = () =>
    publishRelease('v3.4.1', 'a'.repeat(40), 'Notes', {
      lookup: async () => false,
      check,
      create: () => {
        throw lost
      },
    })
  await expect(publish()).rejects.toBe(lost)
  expect(check).toHaveBeenCalledTimes(2)
  check
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {
      throw moved
    })
  await expect(publish()).rejects.toMatchObject({ errors: [lost, moved] })
})

it('only attempts creation for a missing release', async () => {
  const check = (status: number) =>
    hasMatchingRelease(
      'v3.4.0',
      'Notes',
      async () => new Response(null, { status })
    )
  expect(await check(404)).toBe(false)
  for (const status of [401, 403, 429, 500])
    await expect(check(status)).rejects.toThrow(`HTTP ${status}`)
  await expect(hasMatchingRelease('v3.4.0', ' ')).rejects.toThrow('Empty')
})

it('uses the original contributor names when retrying the GitHub release', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'vuefire-notes-'))
  try {
    const file = join(cwd, 'release-notes.md')
    const entry = parseChangelog('v3.4.1', header + '\nChanges')
    const render = (login: string) =>
      releaseNotes(entry, () => ({
        authors: new Map(),
        credits: new Set([login]),
      }))
    const original = render('before')
    writeFileSync(file, original + '\n')
    const request = async () =>
      Response.json({
        tag_name: entry.tag,
        name: entry.tag,
        body: original,
        draft: false,
        prerelease: false,
      })
    await expect(
      hasMatchingRelease(entry.tag, render('after'), request)
    ).rejects.toThrow('differs')
    expect(
      await hasMatchingRelease(entry.tag, savedNotes(file, entry), request)
    ).toBe(true)
    writeFileSync(file, original.replace('v3.4.0', 'v3.3.0'))
    expect(() => savedNotes(file, entry)).toThrow(
      'Expected saved release notes'
    )
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})

function initRepository(cwd: string) {
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.org',
        '-c',
        'commit.gpgSign=false',
        '-c',
        'tag.gpgSign=false',
        ...args,
      ],
      { cwd, encoding: 'utf8' }
    ).trim()
  git('init', '-q')
  git('commit', '--allow-empty', '-m', 'base')
  return git
}

it('checks both kinds of comparison tag against origin before tagging', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'vuefire-origin-'))
  try {
    const git = initRepository(cwd)
    const base = git('rev-parse', 'HEAD')
    git('tag', 'v1.0.0')
    git('tag', '-a', 'nuxt-vuefire@1.0.0', '-m', 'Nuxt')
    const origin = join(cwd, 'remote.git')
    git('clone', '--quiet', '--bare', '--no-local', cwd, origin)
    git('remote', 'add', 'origin', origin)
    assertRemoteTag('v1.0.0', base, cwd)
    assertRemoteTag('nuxt-vuefire@1.0.0', base, cwd)
    git('tag', 'v1.0.1')
    expect(() => assertRemoteTag('v1.0.1', base, cwd)).toThrow('no tag')
    git('commit', '--allow-empty', '-m', 'changed')
    const other = git('rev-parse', 'HEAD')
    expect(() => assertRemoteTag('v1.0.0', other, cwd)).toThrow(base)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}, 15000)

it.each(['v', 'nuxt-vuefire@'])(
  'checks the generated %s files before tagging',
  (prefix) => {
    const path = mkdtempSync(join(tmpdir(), 'vuefire-preflight-'))
    try {
      const tag = prefix + '1.1.2'
      const { name, version } = resolveTag(tag)
      const manifest = join(path, 'package.json')
      const changelog = join(path, 'CHANGELOG.md')
      const section = `## [1.1.2](${compare}${prefix}1.1.1...${tag}) (2026-04-15)`
      const prior = '\n\n## [1.1.1](older)\nPrevious changes'
      writeFileSync(manifest, JSON.stringify({ name, version: '1.1.1' }))
      expect(() => validateRelease(tag, path)).toThrow('does not match')
      writeFileSync(manifest, JSON.stringify({ name, version }))
      writeFileSync(changelog, section + '\n  \n' + prior)
      expect(() => validateRelease(tag, path)).toThrow('empty changelog entry')
      writeFileSync(changelog, section + '\nUpdate dependencies' + prior)
      const git = initRepository(path)
      expect(() => validateRelease(tag, path)).toThrow(
        'missing from the history'
      )
      git('tag', prefix + '1.1.1')
      expect(validateRelease(tag, path).lines).toEqual(['Update dependencies'])
      git('checkout', '-q', '--orphan', 'unrelated')
      git('commit', '--allow-empty', '-m', 'unrelated history')
      expect(() => validateRelease(tag, path)).toThrow(
        'missing from the history'
      )
    } finally {
      rmSync(path, { recursive: true, force: true })
    }
  },
  15000
)

it('prepares and checks a manual stable release without creating or pushing tags', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'vuefire-stable-'))
  try {
    const git = initRepository(cwd)
    const base = git('rev-parse', 'HEAD')
    const tags = ['v3.4.1', 'nuxt-vuefire@1.3.0']
    git('tag', 'v3.4.0')
    git('tag', 'nuxt-vuefire@1.2.0')
    git('remote', 'add', 'origin', cwd)
    for (const tag of tags) {
      const { name, path, version } = resolveTag(tag)
      const dir = join(cwd, path)
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({ name, version })
      )
      const previous = path === '.' ? 'v3.4.0' : 'nuxt-vuefire@1.2.0'
      writeFileSync(
        join(dir, 'CHANGELOG.md'),
        `## [${version}](${compare}${previous}...${tag})\nChanges`
      )
    }
    const run = (command: string) =>
      execFileSync(
        process.execPath,
        [join(process.cwd(), 'scripts/release-notes.ts'), command, ...tags],
        { cwd, encoding: 'utf8' }
      ).trim()
    const trailers = run('prepare')
    expect(trailers).toBe(
      `Release-Base: v3.4.1 v3.4.0 ${base}\nRelease-Base: nuxt-vuefire@1.3.0 nuxt-vuefire@1.2.0 ${base}`
    )
    git('add', '.')
    git('commit', '-m', 'release: stable', '-m', trailers)
    expect(run('check')).toBe(trailers)
    expect(git('tag', '--list', ...tags)).toBe('')
    expect(git('status', '--porcelain')).toBe('')
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}, 30000)

it('pins the comparison before npm and renders without the original base tag', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'vuefire-validate-'))
  const output = join(cwd, 'outputs')
  try {
    const git = initRepository(cwd)
    git('tag', 'v3.4.0')
    const base = git('rev-parse', 'HEAD')
    writeFileSync(
      join(cwd, 'package.json'),
      JSON.stringify({ name: 'vuefire', version: '3.4.1' })
    )
    writeFileSync(join(cwd, 'CHANGELOG.md'), header + '\nRelease notes')
    const tag = 'v3.4.1'
    expect(() => confirmedRelease(tag, cwd)).toThrow('confirmed comparison')
    const trailer = releaseBase(validateRelease(tag, cwd))
    expect(trailer).toBe(`Release-Base: v3.4.1 v3.4.0 ${base}`)
    git('commit', '--allow-empty', '-m', 'intermediate')
    const other = git('rev-parse', 'HEAD')
    git(
      'commit',
      '--allow-empty',
      '-m',
      'release',
      '-m',
      trailer + '\nRelease-Base: nuxt-vuefire@1.3.0 nuxt-vuefire@1.2.0 ' + other
    )
    const head = git('rev-parse', 'HEAD')
    execFileSync(
      process.execPath,
      [join(process.cwd(), 'scripts/release-notes.ts'), 'validate'],
      {
        cwd,
        env: {
          PATH: process.env.PATH,
          GH_HOST: 'github.invalid',
          GITHUB_OUTPUT: output,
          GITHUB_REF_NAME: 'v3.4.1',
        },
      }
    )
    expect(readFileSync(output, 'utf8')).toBe(
      `path=.\nnpm_tag=latest\nbase_sha=${base}\nrelease_sha=${head}\n`
    )
    git('tag', '-f', 'v3.4.0', other)
    expect(() => confirmedRelease(tag, cwd)).toThrow('confirmed comparison')
    expect(publishedEntry('v3.4.1', base, head, cwd).range).toBe(
      `${base}...${head}`
    )
    git('tag', '-d', 'v3.4.0')
    const entry = publishedEntry('v3.4.1', base, head, cwd)
    expect(releaseNotes(entry, noAuthors)).toContain(
      `${compare}${base}...${head}`
    )
    expect(() => publishedEntry('v3.4.1', base, base, cwd)).toThrow(
      'exact commits'
    )
    expect(() => publishedEntry('v3.4.1', '', head, cwd)).toThrow(
      'exact commits'
    )
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}, 30000)

it.each(['v', 'nuxt-vuefire@'])(
  'requires a stable base for %s stable releases',
  (prefix) => {
    const tag = prefix + '3.4.1'
    for (const channel of ['alpha', 'beta', 'rc']) {
      const entry = `# [3.4.1](${compare}${tag}-${channel}.0...${tag})\nChanges`
      expect(() => parseChangelog(tag, entry)).toThrow('previous stable')
    }
    const beta = tag + '-beta.1'
    const range = `${tag}-beta.0...${beta}`
    expect(
      parseChangelog(beta, `# [3.4.1-beta.1](${compare}${range})\nChanges`)
        .range
    ).toBe(range)
  }
)

it.each([
  ['v3.4.0', '.', 'latest'],
  ['v3.4.0-alpha.1', '.', 'alpha'],
  ['nuxt-vuefire@1.3.0-beta.0', 'packages/nuxt', 'beta'],
  ['nuxt-vuefire@1.3.0-rc.2', 'packages/nuxt', 'rc'],
])('routes %s to its package and npm channel', (tag, path, npmTag) => {
  expect(resolveTag(tag)).toMatchObject({ path, npmTag })
  expect(validateVersion(resolveTag(tag).version)).toBe(true)
})

it.each([
  '3.4.0-next.0',
  '3.4.0-beta',
  '3.4.0+build.1',
  'v3.4.0',
  '3.04.0',
  '3.4.0-rc.01',
  '9007199254740992.0.0',
  '3.4.0-beta.' + '9'.repeat(246),
])(
  'rejects unsupported custom version %s at the prompt and in CI',
  (version) => {
    expect(validateVersion(version)).toEqual(expect.any(String))
    for (const prefix of ['v', 'nuxt-vuefire@']) {
      expect(() => resolveTag(prefix + version)).toThrow()
    }
  }
)

it.each(['v3', 'v3.4.0-next.1', 'other@1.0.0', 'nuxt-vuefire@v1.0.0'])(
  'rejects %s instead of publishing to latest',
  (tag) => expect(() => resolveTag(tag)).toThrow()
)

it.each([
  ['v3.3.0', 'v3.2.3'],
  ['v3.3.0-beta.0', 'v3.2.3'],
  ['nuxt-vuefire@1.2.0', 'nuxt-vuefire@1.1.2'],
  ['nuxt-vuefire@1.2.0-beta.0', 'nuxt-vuefire@1.1.2'],
])('uses only the section for %s and its full comparison', (tag, base) => {
  const { path } = resolveTag(tag)
  const changelog = readFileSync(`${path}/CHANGELOG.md`, 'utf8')
  const notes = releaseNotes(parseChangelog(tag, changelog), noAuthors)
  expect(notes).toContain('### 🚀 Features')
  expect(notes).toContain('### 🐞 Bug Fixes')
  expect(notes.includes('### ⚠ BREAKING CHANGES')).toBe(!tag.includes('-beta'))
  expect(notes).not.toMatch(/^#{1,2} \[/m)
  expect(notes.endsWith(`**Full changelog:** ${compare}${base}...${tag}`)).toBe(
    true
  )
})

it('credits translated guides and cookbooks only in their own package', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'vuefire-credits-'))
  try {
    const git = initRepository(cwd)
    git('tag', 'v1.0.0')
    git('tag', 'nuxt-vuefire@1.0.0')
    const authors = new Map<string, string>()
    for (const path of [
      'guide',
      'de/guide',
      'cookbook',
      'fr/cookbook',
      'nuxt',
      'ja/nuxt',
    ]) {
      const dir = join(cwd, 'docs', path)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'example.md'), path)
      git('add', 'docs')
      git('commit', '-m', path)
      authors.set(git('rev-parse', 'HEAD'), path)
    }
    git('tag', 'v1.1.0')
    git('tag', 'nuxt-vuefire@1.1.0')
    const range =
      git('rev-parse', 'v1.0.0') + '...' + git('rev-parse', 'v1.1.0')
    expect(packageCredits(range, authors, 'v1.1.0', cwd)).toEqual(
      new Set(['guide', 'de/guide', 'cookbook', 'fr/cookbook'])
    )
    expect(packageCredits(range, authors, 'nuxt-vuefire@1.1.0', cwd)).toEqual(
      new Set(['nuxt', 'ja/nuxt'])
    )
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}, 30000)

it('credits contributors once, preserves existing thanks and includes docs authors', () => {
  const sha = 'a'.repeat(40)
  const commit = `([aaaaaaa](https://github.com/vuejs/vuefire/commit/${sha}))`
  const notes = releaseNotes(
    parseChangelog(
      'v3.4.1',
      [
        header,
        'Thanks to @writer',
        '### Security',
        `- Fixed ${commit} ${commit}`,
        `* Other ${commit} by @coder`,
        '### Performance Improvements',
        '# [3.4.0](older)',
        'Previous release',
      ].join('\r\n')
    ),
    () => ({
      authors: new Map([[sha, 'coder']]),
      credits: new Set(['writer', 'docs']),
    })
  )
  expect(notes).toContain('### 🔒 Security')
  expect(notes).toContain('### 🏎 Performance Improvements')
  expect(notes.match(/by @coder/g)).toHaveLength(2)
  expect(notes).not.toContain('by @coder by')
  expect(notes).toContain('Thanks to @coder, @docs for their contributions.')
  expect(notes).not.toContain('Previous release')
})

it.each([
  '',
  header,
  header + '\n\n# [3.4.0](older)\nOther',
  header.replace('v3.4.0', 'v3.4.1') + '\nSelf comparison',
  header.replace('...v3.4.1', '...v3.4.2') + '\nWrong target',
  header.replace('v3.4.0', 'nuxt-vuefire@1.2.0') + '\nWrong package',
])('rejects a missing, empty or mismatched changelog entry', (changelog) => {
  expect(() => parseChangelog('v3.4.1', changelog)).toThrow()
})
