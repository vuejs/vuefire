// @ts-check
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Application, TSConfigReader } from 'typedoc'
import { MarkdownPageEvent } from 'typedoc-plugin-markdown'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const DEFAULT_OPTIONS = {
  // disableOutputCheck: true,
  cleanOutputDir: true,
  excludeInternal: true,
  readme: 'none',
  out: path.resolve(__dirname, '../docs/api').replace(/\\/g, '/'),
  entryFileName: 'index.md',
  hideBreadcrumbs: true,
  hidePageHeader: true,
  sluggerConfiguration: { lowercase: false },
}

/**
 *
 * @param {Partial<import('typedoc').TypeDocOptions>} config
 */
export async function createTypeDocApp(config = {}) {
  const options = {
    ...DEFAULT_OPTIONS,
    ...config,
  }

  const app = await Application.bootstrapWithPlugins(options)

  // If you want TypeDoc to load tsconfig.json / typedoc.json files
  app.options.addReader(new TSConfigReader())

  app.renderer.on(MarkdownPageEvent.END, (page) => {
    if (!page.contents) {
      return
    }
    page.contents = prependYAML(formatReference(page.contents), {
      // The generated Markdown is read-only. Declarations link to source.
      editLink: false,
    })
  })

  async function serve() {
    app.convertAndWatch(handleProject)
  }

  async function build() {
    if (
      (await exists(options.out)) &&
      (await fs.stat(options.out)).isDirectory()
    ) {
      await fs.rm(options.out, { recursive: true })
    }
    const project = await app.convert()
    return handleProject(project)
  }

  /**
   *
   * @param {import('typedoc').ProjectReflection | undefined} project
   */
  async function handleProject(project) {
    if (project) {
      // TypeDoc also records declarations inherited from dependencies.
      for (const reflection of Object.values(project.reflections)) {
        if (!('sources' in reflection) || !Array.isArray(reflection.sources))
          continue
        const sources = reflection.sources.filter(({ fileName }) =>
          /^(?:packages\/nuxt\/)?src\//.test(fileName)
        )
        reflection.sources = sources.length ? sources : undefined
      }
      try {
        await app.generateOutputs(project)
        app.logger.info(`generated at ${options.out}.`)
      } catch (error) {
        app.logger.error(String(error))
      }
    } else {
      app.logger.error('No project')
    }
  }

  return {
    build,
    serve,
  }
}

/** @param {string} path */
async function exists(path) {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

/**
 * @typedef {Record<string, string | number | boolean>} FrontMatterVars
 */

/**
 * Prepends YAML block to a string
 * @param {string} contents - string to prepend to
 * @param {FrontMatterVars} vars - object of required front matter variables
 */
function prependYAML(contents, vars) {
  return contents
    .replace(/^/, toYAML(vars) + '\n\n')
    .replace(/[\r\n]{3,}/g, '\n\n')
}

/**
 * Converts YAML object to a YAML string
 * @param {FrontMatterVars} vars
 */
function toYAML(vars) {
  const yaml = `---
${Object.entries(vars)
  .map(
    ([key, value]) =>
      `${key}: ${
        typeof value === 'string' ? `"${escapeDoubleQuotes(value)}"` : value
      }`
  )
  .join('\n')}
---`
  return yaml
}

/**
 * Escapes double quotes in a string
 * @param {string} str - string to escape
 */
function escapeDoubleQuotes(str) {
  return str.replace(/"/g, '\\"')
}

/** @param {string} name */
function moduleExample(name) {
  const appCheck = name === 'VueFireAppCheck'
  const provider = appCheck
    ? "import { ReCaptchaEnterpriseProvider } from 'firebase/app-check'\n"
    : ''
  const module = appCheck
    ? `VueFireAppCheck({
      provider: new ReCaptchaEnterpriseProvider('your-public-site-key'),
    })`
    : name + '()'
  return `import { createApp } from 'vue'
${provider}import { VueFire, ${name} } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [
    ${module},
  ],
})`
}

// Keep examples next to the generation step. Never edit generated Markdown.
const examples = {
  useCollection: `\`\`\`vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const todos = useCollection(collection(db, 'todos'))
</script>

<template>
  <p v-for="todo in todos" :key="todo.id">{{ todo.text }}</p>
</template>
\`\`\`

[Try the simulated example](/playground/#Playground)`,
  useDocument:
    "import { doc } from 'firebase/firestore'\nimport { useDocument, useFirestore } from 'vuefire'\n\nconst todo = useDocument(doc(useFirestore(), 'todos', 'first'))",
  useDatabaseList:
    "import { ref } from 'firebase/database'\nimport { useDatabase, useDatabaseList } from 'vuefire'\n\nconst todos = useDatabaseList(ref(useDatabase(), 'todos'))",
  useDatabaseObject:
    "import { ref } from 'firebase/database'\nimport { useDatabase, useDatabaseObject } from 'vuefire'\n\nconst todo = useDatabaseObject(ref(useDatabase(), 'todos/first'))",
  useStorageFile:
    "import { ref } from 'firebase/storage'\nimport { useFirebaseStorage, useStorageFile } from 'vuefire'\n\nconst file = ref(useFirebaseStorage(), 'avatars/me.png')\nconst { url, upload } = useStorageFile(file)",
  useStorageFileUrl:
    "import { ref } from 'firebase/storage'\nimport { useFirebaseStorage, useStorageFileUrl } from 'vuefire'\n\nconst file = ref(useFirebaseStorage(), 'avatars/me.png')\nconst { url } = useStorageFileUrl(file)",
  useStorageFileMetadata:
    "import { ref } from 'firebase/storage'\nimport { useFirebaseStorage, useStorageFileMetadata } from 'vuefire'\n\nconst file = ref(useFirebaseStorage(), 'avatars/me.png')\nconst { metadata } = useStorageFileMetadata(file)",
  getCurrentUser:
    "import { getCurrentUser } from 'vuefire'\n\nconst user = await getCurrentUser()",
  updateCurrentUserProfile:
    "import { updateCurrentUserProfile } from 'vuefire'\n\nawait updateCurrentUserProfile({ displayName: 'Alex' })",
  VueFire:
    "import { VueFire } from 'vuefire'\n\napp.use(VueFire, { firebaseApp })",
  VueFireAuthWithDependencies:
    "import { VueFireAuthWithDependencies } from 'vuefire'\nimport { browserLocalPersistence } from 'firebase/auth'\n\nconst auth = VueFireAuthWithDependencies({\n  dependencies: { persistence: browserLocalPersistence },\n})",
  VueFireAuthOptionsFromAuth:
    "import { getAuth } from 'firebase/auth'\nimport { VueFireAuthOptionsFromAuth } from 'vuefire'\n\nconst auth = VueFireAuthOptionsFromAuth({ auth: getAuth(firebaseApp) })",
  databaseDefaultSerializer:
    "import { databaseDefaultSerializer } from 'vuefire'\n\nif (snapshot.exists()) {\n  const record = databaseDefaultSerializer(snapshot)\n}",
  useSSRInitialState:
    "import { useSSRInitialState } from 'vuefire'\n\nconst state = useSSRInitialState(undefined, firebaseApp)",
}
/** @param {string} source */
function formatReference(source) {
  if (/^# API Documentation$/m.test(source))
    return '# API reference\n\nFind a VueFire function by service or name.\n\n<ApiExplorer />'
  const name = source.match(/^# Function: (\w+)\(\)$/m)?.[1]
  if (!name) return source
  // Hoist only the first paragraph of the first signature. Keep every
  // generated type, source URL and overload anchor intact.
  const summary = source.match(
    /^Defined in: [^\n]+\n\n([^#>\n].*(?:\n[^\n]+)*)/m
  )
  if (!summary) return source
  let example = examples[/** @type {keyof typeof examples} */ (name)]
  if (
    !example &&
    /^use\w+$/.test(name) &&
    source.includes('**' + name + '**(') &&
    /^> \*\*\w+\*\*\((?:\`\w+\?\`(?:, )?)*\)/m.test(source)
  ) {
    const variable = name.slice(3, 4).toLowerCase() + name.slice(4)
    example =
      'import { ' +
      name +
      " } from 'vuefire'\n\nconst " +
      variable +
      ' = ' +
      name +
      '()'
  }
  const existing = source.match(/^## Example\n+(```[\s\S]+?```)/m)
  if (existing) {
    example = existing[1]
    // Released JSDoc examples omit the required Firebase app and provider.
    if (
      [
        'VueFireAuth',
        'VueFireAppCheck',
        'VueFireDatabaseOptionsAPI',
        'VueFireFirestoreOptionsAPI',
      ].includes(name) &&
      !example.includes('firebaseApp')
    )
      example = moduleExample(name)
    source = source.replace(existing[0], '')
  }
  const snippet = example
    ? '\n\n## Example\n\n' +
      (example.startsWith('```') ? example : '```js\n' + example + '\n```')
    : ''
  const title = '# ' + name + '() %{#Function-' + name + '-}%'
  const description = summary[1]
  let result = source
    .replace(summary[0], () => summary[0].slice(0, -description.length))
    .replace(
      /^# Function: \w+\(\)\n+(?:Firestore\n+)?/m,
      () =>
        title +
        '\n\n' +
        description +
        snippet +
        (snippet && !source.includes('## Call Signature')
          ? '\n\n## Signature'
          : '') +
        '\n\n'
    )
  if (name === 'useCollection' || name === 'useDocument') {
    let i = 0
    result = result.replace(/^## Call Signature$/gm, () =>
      i++ === 0
        ? '## Inferred type %{#Call-Signature}%'
        : '## Explicit type %{#Call-Signature-1}%'
    )
  }
  return result
}
