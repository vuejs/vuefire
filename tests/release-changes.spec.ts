// @vitest-environment node
import { expect, it } from 'vitest'
import { hasReleaseChanges } from '../scripts/release-changes'

const manifest = { name: 'example', dependencies: { vue: '3' } }
const previous = JSON.stringify({ ...manifest, devDependencies: { vite: '6' } })

it('ignores adding, removing and changing development dependencies', () => {
  const next = { ...manifest, devDependencies: { vite: '7' } }
  expect(hasReleaseChanges(previous, next)).toBe(false)
  expect(hasReleaseChanges(previous, manifest)).toBe(false)
  expect(hasReleaseChanges(JSON.stringify(manifest), next)).toBe(false)
})

it('keeps changes to published fields, including export condition order', () => {
  expect(
    hasReleaseChanges(previous, { ...manifest, dependencies: { vue: '4' } })
  ).toBe(true)
  expect(
    hasReleaseChanges(previous, { ...manifest, peerDependencies: { vue: '3' } })
  ).toBe(true)
  expect(
    hasReleaseChanges(
      JSON.stringify({ exports: { node: './node.js', default: './index.js' } }),
      { exports: { default: './index.js', node: './node.js' } }
    )
  ).toBe(true)
})
