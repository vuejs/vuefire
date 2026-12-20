import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vitepress'

const root = fileURLToPath(new URL('./docs-v2/', import.meta.url))
const revision = '0ad6614a929690f9b47eb99f620dd647f69c0a3a'
const tree = revision + ':packages/documentation/docs'

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' })
  } catch (cause) {
    throw new Error(
      'Cannot read the VueFire 2.x archive. Fetch the history with `git fetch origin v2`.',
      { cause }
    )
  }
}

export async function buildArchive(output) {
  if (basename(output) !== 'v2')
    throw Error('Expected the archive output directory to end in /v2')
  // Read the pinned pages without installing or executing the old VuePress project.
  const pages = git('ls-tree', '-r', '--full-tree', '--name-only', tree)
    .trim()
    .split('\n')
    .filter((path) => path.endsWith('.md'))

  if (!pages.includes('README.md'))
    throw Error('VueFire v2 archive is missing its home page')

  await mkdir(join(root, 'temp'), { recursive: true })
  const source = await mkdtemp(join(root, 'temp/site-'))
  try {
    const logo = 'vuefire-logo.svg'
    await mkdir(join(source, 'public'))
    await writeFile(
      join(source, 'public', logo),
      git('show', tree + '/.vuepress/public/' + logo)
    )
    for (const path of pages) {
      const target = join(source, path.replace(/README\.md$/, 'index.md'))
      const text = git('show', tree + '/' + path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, adapt(text, path))
    }
    process.env.VUEFIRE_V2_SOURCE = source
    process.env.VUEFIRE_V2_OUTPUT = output
    await build(root)
  } finally {
    await rm(source, { recursive: true, force: true })
  }
}

function adapt(text, path) {
  if (path === 'vuexfire/writing-data.md') {
    text = text.replaceAll(
      'getting-started.md#plugin',
      'getting-started.md#easy-access-to-firebase-database'
    )
  }
  return (
    text
      .replace(
        /^---\nhome: true[\s\S]*?<div class="features">/,
        `---
layout: home
hero:
  name: VueFire
  tagline: Realtime bindings between Vue/Vuex and Firebase
  image:
    src: /vuefire-logo.svg
    alt: VueFire
  actions:
    - theme: brand
      text: Get started
      link: /vuefire/
---

<div class="features">`
      )
      .replace(/^:::miniwarn/gm, '::: warning')
      .replace(/^(:::)(tip|warning)/gm, '::: $2')
      .replace(
        /In order to get started make sure to install the latest version of .+ as well as .+:/g,
        'These examples use the Firebase 7 SDK with Vue 2.'
      )
      .replaceAll('vuefire firebase', 'vuefire@2 firebase@7')
      .replaceAll('vuexfire firebase', 'vuexfire@3 firebase@7')
      .replaceAll('#rtdbBind', '#rtdbbind')
      .replaceAll('#rtdbUnbind', '#rtdbunbind')
      // VuePress counted the first heading as 1, VitePress starts at 0.
      .replaceAll('#options-2', '#options-1')
      .replaceAll('#options-4', '#options-3')
      .replaceAll('#options-serialize-2', '#options-serialize-1')
      .replace(
        'https://vuefire.vuejs.org/api/vuefire.html',
        '../api/vuefire.md'
      )
      .replace(/\[like\n  (.+)\]\(#TODO-cookbook\)/, 'like $1')
      .replace(
        '](#TODO)',
        '](../vuefire/binding-subscriptions.md#references-firestore-only)'
      )
  )
}
