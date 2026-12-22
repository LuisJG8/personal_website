import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './index.js' with { type: 'cf-worker' }

// No automatic provisioning, public endpoint or route. See README before enabling.
const database = process.env.VISITORS_D1_ID
const enabled = Boolean(database && process.env.VISITORS_FREE_VERIFIED === 'yes')

export default defineConfig({
  worker: {
    name: 'portfolio-visitors',
    compatibilityDate: '2026-12-16',
    entrypoint,
    workersDev: false,
    previewUrls: false,
    observability: { enabled: false },
    triggers: enabled ? [{ type: 'scheduled', schedule: '*/5 * * * *' }] : [],
    env: {
      DB: bindings.d1({ id: database || '00000000-0000-4000-8000-000000000001' }),
      MODE: bindings.text(enabled ? 'enabled' : database ? 'off' : 'local'),
      ...(enabled && { VISITOR_KEY: bindings.secret() }),
    },
  },
})
