import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import semver from 'semver'

class TemporaryRegistryError extends Error {}

async function publishedVersions(timeout: number): Promise<string[]> {
  const response = await fetch('https://registry.npmjs.org/vuefire', {
    headers: {
      Accept: 'application/vnd.npm.install-v1+json',
      'Cache-Control': 'no-cache',
    },
    signal: AbortSignal.timeout(timeout),
  })
  if (response.status === 429 || response.status >= 500)
    throw new TemporaryRegistryError(
      `npm registry returned HTTP ${response.status}`
    )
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
  const deadline = Date.now() + 300000
  let lastError: unknown
  for (let attempt = 0; attempt < 21; attempt++) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    try {
      const match = semver.maxSatisfying(
        await versions(Math.min(remaining, 10000)),
        range
      )
      if (match) return match
      lastError = undefined
    } catch (error) {
      const transient =
        error instanceof TemporaryRegistryError ||
        (error instanceof Error && error.name === 'TimeoutError')
      if (!transient) throw error
      lastError = error
    }
    if (attempt === 20 || Date.now() + 15000 >= deadline) break
    await wait(15000)
  }
  if (lastError) throw lastError
  throw new Error(
    `No published vuefire version satisfies ${range}. Check the core release before retrying.`
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pkg = JSON.parse(readFileSync('packages/nuxt/package.json', 'utf8'))
  const version = await waitForVueFire(pkg.peerDependencies.vuefire)
  console.log(`Found vuefire@${version} on npm`)
}
