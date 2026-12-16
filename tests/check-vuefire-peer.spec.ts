// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { waitForVueFire } from '../scripts/check-vuefire-peer'

it('waits for the stable core to reach npm before publishing the module', async () => {
  const versions = vi
    .fn<() => Promise<string[]>>()
    .mockResolvedValueOnce(['3.3.0', '3.4.0-beta.1'])
    .mockResolvedValueOnce(['3.3.0', '3.4.0'])
  const wait = vi.fn()
  expect(await waitForVueFire('>=3.4.0', versions, wait)).toBe('3.4.0')
  expect(wait).toHaveBeenCalledExactlyOnceWith(15000)
})

it('accepts a published beta when the peer explicitly allows it', async () => {
  expect(
    await waitForVueFire('>=3.4.0-beta.0', async () => ['3.4.0-beta.0'])
  ).toBe('3.4.0-beta.0')
})

it('stops on an invalid peer, missing compatible version or failed lookup', async () => {
  const versions = vi.fn(async () => ['3.3.0'])
  const wait = vi.fn()
  await expect(waitForVueFire('invalid', versions, wait)).rejects.toThrow(
    'Invalid'
  )
  expect(versions).not.toHaveBeenCalled()
  await expect(waitForVueFire('>=3.4.0', versions, wait)).rejects.toThrow(
    'No published'
  )
  expect(wait).toHaveBeenCalledTimes(20)
  versions.mockRejectedValueOnce(new Error('unavailable'))
  await expect(waitForVueFire('>=3.4.0', versions, wait)).rejects.toThrow(
    'unavailable'
  )
})
