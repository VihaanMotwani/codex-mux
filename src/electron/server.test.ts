import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { startLocalMuxServer } from './server'

describe('native mux server', () => {
  it('binds only to loopback and disposes the bridge on shutdown', async () => {
    const dispose = vi.fn()
    const server = await startLocalMuxServer({
      port: 0,
      createServer: () => ({
        app: (_request: IncomingMessage, response: ServerResponse) => {
          response.statusCode = 200
          response.end('codex-mux')
        },
        attachWebSocket: vi.fn(),
        dispose,
      }),
    })

    const response = await fetch(server.url)
    expect(new URL(server.url).hostname).toBe('127.0.0.1')
    expect(await response.text()).toBe('codex-mux')

    await server.stop()
    expect(dispose).toHaveBeenCalledOnce()
  })
})
