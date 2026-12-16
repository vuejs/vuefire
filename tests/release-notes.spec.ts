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
import { expect, it } from 'vitest'
import {
  packageCredits,
  releaseNotes,
  resolveTag,
} from '../scripts/release-notes'

const noAuthors = () => ({
  authors: new Map<string, string>(),
  credits: new Set<string>(),
})
const compare = 'https://github.com/vuejs/vuefire/compare/'
const header = `## [3.4.1](${compare}v3.4.0...v3.4.1)`

it.each(['v', 'nuxt-vuefire@'])(
  'requires a stable base for %s stable releases',
  (prefix) => {
    const tag = prefix + '3.4.1'
    for (const channel of ['alpha', 'beta', 'rc']) {
      const entry = `# [3.4.1](${compare}${tag}-${channel}.0...${tag})\nChanges`
      expect(() => releaseNotes(tag, entry, noAuthors)).toThrow(
        'previous stable'
      )
    }
    const beta = tag + '-beta.1'
    const range = `${tag}-beta.0...${beta}`
    expect(
      releaseNotes(
        beta,
        `# [3.4.1-beta.1](${compare}${range})\nChanges`,
        noAuthors
      )
    ).toContain(range)
  }
)

it.each([
  ['v3.4.0', '.', 'latest'],
  ['v3.4.0-alpha.1', '.', 'alpha'],
  ['nuxt-vuefire@1.3.0-beta.0', 'packages/nuxt', 'beta'],
  ['nuxt-vuefire@1.3.0-rc.2', 'packages/nuxt', 'rc'],
])('routes %s to its package and npm channel', (tag, path, npmTag) => {
  expect(resolveTag(tag)).toMatchObject({ path, npmTag })
})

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
  const notes = releaseNotes(tag, changelog, noAuthors)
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
  try {
    git('init', '-q')
    git('commit', '--allow-empty', '-m', 'base')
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
    expect(packageCredits('v1.0.0...v1.1.0', authors, cwd)).toEqual(
      new Set(['guide', 'de/guide', 'cookbook', 'fr/cookbook'])
    )
    expect(
      packageCredits('nuxt-vuefire@1.0.0...nuxt-vuefire@1.1.0', authors, cwd)
    ).toEqual(new Set(['nuxt', 'ja/nuxt']))
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}, 30000)

it('credits contributors once, preserves existing thanks and includes docs authors', () => {
  const sha = 'a'.repeat(40)
  const commit = `([aaaaaaa](https://github.com/vuejs/vuefire/commit/${sha}))`
  const notes = releaseNotes(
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
    ].join('\r\n'),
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
  expect(() => releaseNotes('v3.4.1', changelog, noAuthors)).toThrow()
})
