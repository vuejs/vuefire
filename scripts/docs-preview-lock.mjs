import { existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// Windows can briefly keep a handle open on a newly created directory.
export async function moveDirectory(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      return renameSync(from, to)
    } catch (error) {
      if (
        process.platform !== 'win32' ||
        !['EPERM', 'EBUSY', 'EACCES'].includes(error.code) ||
        existsSync(to) ||
        attempt >= 5
      )
        throw error
      await delay(25 * 2 ** attempt)
    }
  }
}

// Publish a non-empty directory in one rename so a competing process always
// sees the owner. Reclaim only the exact marker of a process known to be gone.
export async function withPreviewLock(out, staging, run) {
  const lock = out + '.publishing'
  const claim = join(staging, 'claim')
  const pid = String(process.pid)
  mkdirSync(join(claim, pid), { recursive: true })
  try {
    await moveDirectory(claim, lock)
  } catch (error) {
    if (!existsSync(lock)) throw error
    const owners = readdirSync(lock)
    const [owner] = owners
    if (owners.length !== 1 || !/^[1-9]\d*$/.test(owner)) throw error
    try {
      process.kill(Number(owner), 0)
      throw new Error('Preview build already running (PID ' + owner + ')')
    } catch (cause) {
      if (cause.code !== 'ESRCH') throw cause
    }
    await moveDirectory(join(lock, owner), join(lock, pid))
  }

  const backup = join(lock, pid, 'previous')
  try {
    if (existsSync(backup)) {
      // A previous owner stopped between renames or before cleaning up.
      const recovered = existsSync(out) ? staging + '.previous' : out
      await moveDirectory(backup, recovered)
      console.warn('Recovered previous preview at', recovered)
    }
    await run(backup)
  } finally {
    // Release atomically. Never delete a backup if restoration failed.
    if (!existsSync(backup))
      await moveDirectory(lock, join(staging, 'released'))
  }
}
