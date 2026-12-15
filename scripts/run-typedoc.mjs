import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTypeDocApp } from './typedoc-markdown.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const toPosix = (p) => p.replace(/\\/g, '/')

createTypeDocApp({
  name: 'API Documentation',
  tsconfig: toPosix(path.resolve(__dirname, './typedoc.tsconfig.json')),
  categorizeByGroup: true,
  githubPages: false,
  basePath: toPosix(path.resolve(__dirname, '..')),
  disableGit: true,
  gitRevision: process.env.GITHUB_SHA || 'main',
  sourceLinkTemplate:
    'https://github.com/vuejs/vuefire/blob/{gitRevision}/{path}#L{line}',
  plugin: ['typedoc-plugin-markdown'],
  entryPoints: [
    toPosix(path.resolve(__dirname, '../src/index.ts')),
    toPosix(path.resolve(__dirname, '../packages/nuxt/src/module.ts')),
  ],
}).then((app) => app.build())
