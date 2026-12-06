import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as route from './route'
import { generateAllRecurringEvents } from '@/lib/services/recurring-events'

vi.mock('@/lib/services/recurring-events', () => ({
  generateAllRecurringEvents: vi.fn(),
}))

const materialize = vi.mocked(generateAllRecurringEvents)
const handlers = route as unknown as Record<
  string,
  (request: Request) => Promise<Response>
>

function request(method: string, authorization?: string) {
  return new Request('http://localhost/api/cron/materialize-events', {
    method,
    headers: authorization ? { authorization } : {},
  })
}

describe('materialization authorization boundary', () => {
  beforeEach(() => {
    vi.stubEnv('CRON_SECRET', 'isolated-test-secret')
    materialize.mockResolvedValue({ processed: 1, created: 2, errors: [] })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  for (const method of ['GET', 'POST']) {
    for (const authorization of [
      undefined,
      'Bearer wrong',
      'Basic isolated-test-secret',
      'Bearer undefined',
    ]) {
      it(`${method} rejects ${authorization ?? 'missing authorization'} without materializing`, async () => {
        const response = await handlers[method](request(method, authorization))
        expect(response.status).toBe(401)
        expect(materialize).not.toHaveBeenCalled()
      })
    }
    for (const secret of [undefined, '']) {
      it(`${method} fails closed when secret is ${String(secret)}`, async () => {
        vi.stubEnv('CRON_SECRET', secret)
        const response = await handlers[method](
          request(method, `Bearer ${String(secret)}`)
        )
        expect(response.status).toBe(401)
        expect(materialize).not.toHaveBeenCalled()
      })
    }
    it(`${method} permits the authorized seven-day materialization`, async () => {
      const response = await handlers[method](
        request(method, 'Bearer isolated-test-secret')
      )
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        processed: 1,
        created: 2,
        errors: [],
      })
      expect(materialize).toHaveBeenCalledExactlyOnceWith(7)
    })
    it(`${method} preserves authorized failure handling`, async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      materialize.mockRejectedValue(new Error('isolated failure'))
      const response = await handlers[method](
        request(method, 'Bearer isolated-test-secret')
      )
      expect(response.status).toBe(500)
      expect(materialize).toHaveBeenCalledExactlyOnceWith(7)
    })
  }
})
