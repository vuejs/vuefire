// @vitest-environment node
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app'
import { logger } from '../../src/server/logging'
import { ensureAdminApp } from '../../src/server/admin'

vi.mock('firebase-admin/app', () => ({
  getApps: () => [],
  initializeApp: vi.fn(),
  cert: vi.fn(() => 'explicit'),
  applicationDefault: vi.fn(() => 'default'),
}))

describe('Admin credentials on managed deployments', () => {
  beforeEach(() => {
    vi.stubEnv('FUNCTION_NAME', undefined)
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', undefined)
    vi.stubEnv('FIREBASE_PRIVATE_KEY', undefined)
    vi.stubEnv(
      'FIREBASE_CONFIG',
      JSON.stringify({
        projectId: 'platform',
        storageBucket: 'demo.appspot.com',
      })
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  const safeError = new Error(
    '[VueFire] Firebase Admin initialization failed. Check the service account credentials and FIREBASE_CONFIG.'
  )

  it.each([
    ['GOOGLE_APPLICATION_CREDENTIALS', '{"private_key":"private-test-value",}'],
    ['FIREBASE_CONFIG', '{"key":"private-test-value",}'],
  ])('sanitizes invalid JSON in %s', (variable, value) => {
    vi.stubEnv(variable, value)
    expect(() => ensureAdminApp({ projectId: 'demo' })).toThrow(safeError)
    expect(initializeApp).not.toHaveBeenCalled()
  })

  it.each([
    '{"private_key":"secret",}',
    '{"other":"secret"}',
    '{"private_key":true}',
  ])(
    'only logs a static format hint in development for invalid inline credentials (%#)',
    (credentials) => {
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', credentials)
      vi.stubEnv('NODE_ENV', 'production')
      expect(() => ensureAdminApp()).toThrow(safeError)
      expect(warn).not.toHaveBeenCalled()

      vi.stubEnv('NODE_ENV', 'development')
      expect(() => ensureAdminApp()).toThrow(safeError)
      expect(warn.mock.calls).toEqual([
        [
          'Expected GOOGLE_APPLICATION_CREDENTIALS to contain service account JSON with a non-empty private_key string.',
        ],
      ])
      expect(cert).not.toHaveBeenCalled()
    }
  )

  it('does not propagate credential details in SDK errors', () => {
    vi.stubEnv(
      'GOOGLE_APPLICATION_CREDENTIALS',
      '{"private_key":"private-test-value"}'
    )
    vi.mocked(cert).mockImplementationOnce(() => {
      throw new Error('Invalid key: private-test-value')
    })
    expect(() => ensureAdminApp()).toThrow(safeError)
    expect(initializeApp).not.toHaveBeenCalled()
  })

  it('uses inline credentials while retaining platform defaults and explicit options', () => {
    vi.stubEnv(
      'GOOGLE_APPLICATION_CREDENTIALS',
      JSON.stringify({
        private_key: 'test\\nkey',
      })
    )
    ensureAdminApp({ projectId: 'override' }, 'test')
    expect(cert).toHaveBeenCalledWith({ private_key: 'test\nkey' })
    expect(initializeApp).toHaveBeenCalledWith(
      {
        projectId: 'override',
        storageBucket: 'demo.appspot.com',
        credential: 'explicit',
      },
      'test'
    )
  })

  it('honors explicit credentials in a function without FIREBASE_CONFIG', () => {
    vi.stubEnv('FUNCTION_NAME', 'demo')
    vi.stubEnv('FIREBASE_CONFIG', undefined)
    vi.stubEnv('FIREBASE_PRIVATE_KEY', 'test-key')
    vi.stubEnv('FIREBASE_PROJECT_ID', 'demo')
    vi.stubEnv('FIREBASE_CLIENT_EMAIL', 'test@example.com')
    ensureAdminApp({}, 'test')
    expect(cert).toHaveBeenCalledWith({
      projectId: 'demo',
      clientEmail: 'test@example.com',
      privateKey: 'test-key',
    })
    expect(initializeApp).toHaveBeenCalledWith(
      { credential: 'explicit' },
      'test'
    )
  })

  it('reads platform defaults from a config file for inline credentials', () => {
    vi.stubEnv(
      'FIREBASE_CONFIG',
      fileURLToPath(new URL('./firebase-config.json', import.meta.url))
    )
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '{"private_key":"test"}')
    ensureAdminApp({}, 'test')
    expect(initializeApp).toHaveBeenCalledWith(
      {
        projectId: 'demo-vuefire',
        credential: 'explicit',
      },
      'test'
    )
  })

  it.each([undefined, 'identity.json'])(
    'merges explicit options with platform defaults using ADC (credential file: %s)',
    (file) => {
      vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', file)
      ensureAdminApp({ projectId: 'target' }, 'test')
      expect(cert).not.toHaveBeenCalled()
      expect(initializeApp).toHaveBeenCalledWith(
        {
          projectId: 'target',
          storageBucket: 'demo.appspot.com',
          credential: 'default',
        },
        'test'
      )
    }
  )

  it('honors explicit options in a function without FIREBASE_CONFIG', () => {
    vi.stubEnv('FUNCTION_NAME', 'demo')
    vi.stubEnv('FIREBASE_CONFIG', undefined)
    ensureAdminApp({ projectId: 'target' }, 'test')
    expect(initializeApp).toHaveBeenCalledWith(
      { projectId: 'target', credential: 'default' },
      'test'
    )
  })

  it('rejects inline credentials without a private key', () => {
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '{"client_email":"a@b.c"}')
    expect(() => ensureAdminApp()).toThrow(safeError)
    expect(cert).not.toHaveBeenCalled()
    expect(initializeApp).not.toHaveBeenCalled()
  })

  it('reads a credential file outside managed platforms', () => {
    vi.stubEnv('FIREBASE_CONFIG', undefined)
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '/secrets/account.json')
    ensureAdminApp({ projectId: 'demo' }, 'test')
    expect(cert).toHaveBeenCalledWith('/secrets/account.json')
    expect(initializeApp).toHaveBeenCalledWith(
      { projectId: 'demo', credential: 'explicit' },
      'test'
    )
  })

  it('falls back to application default credentials without any configuration', () => {
    vi.stubEnv('FIREBASE_CONFIG', undefined)
    ensureAdminApp({ projectId: 'demo' }, 'test')
    expect(cert).not.toHaveBeenCalled()
    expect(applicationDefault).toHaveBeenCalled()
    expect(initializeApp).toHaveBeenCalledWith(
      { projectId: 'demo', credential: 'default' },
      'test'
    )
  })

  it('keeps automatic initialization for managed credentials', () => {
    ensureAdminApp({}, 'test')
    expect(cert).not.toHaveBeenCalled()
    expect(initializeApp).toHaveBeenCalledWith(undefined, 'test')
  })
})
