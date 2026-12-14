import { readFileSync } from 'node:fs'
import {
  initializeApp as initializeAdminApp,
  cert,
  getApps as getAdminApps,
  applicationDefault,
  // renamed because there seems to be a global Credential type in vscode
  Credential as FirebaseAdminCredential,
  AppOptions,
} from 'firebase-admin/app'
import { logger } from './logging'

const FIREBASE_ADMIN_APP_NAME = 'vuefire-admin'

/**
 * Setups a Firebase Admin App or reuses it
 *
 * @param firebaseAdminOptions - options to pass to the admin app
 * @param name - name of the app
 * @experimental this is experimental and may change in the future
 */
export function ensureAdminApp(
  firebaseAdminOptions?: Omit<AppOptions, 'credential'>,
  name = FIREBASE_ADMIN_APP_NAME
) {
  try {
    return getOrInitializeAdminApp(firebaseAdminOptions, name)
  } catch {
    // JSON parser and SDK exceptions can contain credential material or file paths.
    throw new Error(
      '[VueFire] Firebase Admin initialization failed. Check the service account credentials and FIREBASE_CONFIG.'
    )
  }
}

function getOrInitializeAdminApp(
  firebaseAdminOptions: Omit<AppOptions, 'credential'> | undefined,
  name: string
) {
  // only initialize the admin sdk once
  logger.debug(`Checking if admin app "${name}" exists...`)

  if (!getAdminApps().find((app) => app.name === name)) {
    const {
      // these can be set by the user on other platforms
      FIREBASE_PROJECT_ID,
      FIREBASE_CLIENT_EMAIL,
      FIREBASE_PRIVATE_KEY,
      // set on firebase cloud functions
      FIREBASE_CONFIG,
      // in cloud functions, we can auto initialize
      FUNCTION_NAME,
      GOOGLE_APPLICATION_CREDENTIALS,
    } = process.env

    // Application Default Credentials can read a credential file, but not
    // inline JSON or VueFire's individual service account variables.
    const inlineCredentials = GOOGLE_APPLICATION_CREDENTIALS
      ? GOOGLE_APPLICATION_CREDENTIALS.startsWith('{')
      : !!FIREBASE_PRIVATE_KEY
    const usePlatformCredentials =
      (FIREBASE_CONFIG || FUNCTION_NAME) && !inlineCredentials
    const hasOptions =
      firebaseAdminOptions && Object.keys(firebaseAdminOptions).length > 0
    if (usePlatformCredentials && !hasOptions) {
      logger.debug(`Using FIREBASE_CONFIG env variable for ${FUNCTION_NAME}`)
      initializeAdminApp(undefined, name)
    } else {
      let credential: FirebaseAdminCredential

      if (usePlatformCredentials) {
        // A managed credential file may describe a workload identity, not a certificate.
        credential = applicationDefault()
      } else if (GOOGLE_APPLICATION_CREDENTIALS) {
        if (
          typeof GOOGLE_APPLICATION_CREDENTIALS === 'string' &&
          // ensure it's an object
          GOOGLE_APPLICATION_CREDENTIALS[0] === '{'
        ) {
          logger.debug(
            'Parsing GOOGLE_APPLICATION_CREDENTIALS env variable as JSON'
          )
          const certObject = JSON.parse(GOOGLE_APPLICATION_CREDENTIALS)
          // TODO: some dev only warning about format
          // replace `\` and `n` character pairs w/ single `\n` character
          certObject.private_key = certObject.private_key?.replace(/\\n/g, '\n')
          if (!certObject.private_key) {
            throw new Error(
              'private_key is missing in GOOGLE_APPLICATION_CREDENTIALS json'
            )
          }
          credential = cert(certObject)
        } else {
          logger.debug(
            'using GOOGLE_APPLICATION_CREDENTIALS env variable as a file path'
          )
          credential = cert(GOOGLE_APPLICATION_CREDENTIALS)
        }
      } else if (FIREBASE_PRIVATE_KEY) {
        // This version should work in Firebase Functions and other providers while applicationDefault() only works on
        // Firebase deployments
        logger.debug('Using FIREBASE_PRIVATE_KEY env variable')
        credential = cert({
          projectId: FIREBASE_PROJECT_ID,
          clientEmail: FIREBASE_CLIENT_EMAIL,
          // replace `\` and `n` character pairs w/ single `\n` character
          privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        })
      } else {
        // automatically picks up the service account file path from the env variable
        logger.debug('Using applicationDefault()')
        credential = applicationDefault()
      }
      // No credentials were provided, this will fail so we throw an explicit error
      // TODO: add link to vuefire docs
      //         logger.warn(
      //           `\
      // You must provide admin credentials during development. See https://firebase.google.com/docs/admin/setup#initialize-sdk for more information. It must be made available through GOOGLE_APPLICATION_CREDENTIALS env variable as a full resolved path or a JSON string.
      // You can also set the FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY and FIREBASE_PROJECT_ID env variables. Note this environment variable is automatically set on Firebase Cloud Functions.\
      // `
      //         )
      //         throw new Error('admin-app/missing-credentials')

      // Passing options disables the Admin SDK's automatic FIREBASE_CONFIG
      // handling. Preserve its defaults for both inline and file-based config.
      const platformOptions = FIREBASE_CONFIG
        ? JSON.parse(
            FIREBASE_CONFIG.startsWith('{')
              ? FIREBASE_CONFIG
              : readFileSync(FIREBASE_CONFIG, 'utf8')
          )
        : {}
      initializeAdminApp(
        {
          ...platformOptions,
          ...firebaseAdminOptions,
          credential,
        },
        name
      )
    }
  }

  // we know have a valid admin app
  return getAdminApps().find((app) => app.name === name)!
}
