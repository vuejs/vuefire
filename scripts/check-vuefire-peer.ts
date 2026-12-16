import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import semver from 'semver'

async function publishedVersions(): Promise<string[]> {
  const response = await fetch('https://registry.npmjs.org/vuefire', {
    headers: {
      Accept: 'application/vnd.npm.install-v1+json',
      'Cache-Control': 'no-cache',
    },
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok)
    throw new Error(`npm registry returned HTTP ${response.status}`)
  const pkg = (await response.json()) as { versions: Record<string, unknown> }
  return Object.keys(pkg.versions)
}

// The two tags start independent jobs and the core can take a few minutes to appear.
export async function waitForVueFire(
  range: string,
  versions = publishedVersions,
  wait = delay
) {
  if (!range || !semver.validRange(range))
    throw new Error('Invalid vuefire peer range')
  for (let attempt = 0; attempt < 21; attempt++) {
    if (attempt) await wait(15000)
    const match = semver.maxSatisfying(await versions(), range)
    if (match) return match
  }
  throw new Error(
    `No published vuefire version satisfies ${range}. Check the core release before retrying.`
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pkg = JSON.parse(readFileSync('packages/nuxt/package.json', 'utf8'))
  const version = await waitForVueFire(pkg.peerDependencies.vuefire)
  console.log(`Found vuefire@${version} on npm`)
}
