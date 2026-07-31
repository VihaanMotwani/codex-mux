import {
  createServer as createHttpServer,
  type IncomingMessage,
  type RequestListener,
  type ServerResponse,
} from 'node:http'
import { createServer as createCodexServer } from '../server/httpServer.js'
import { resolveCodexCommand } from '../commandResolution.js'

type BridgeServer = {
  app: RequestListener | ((request: IncomingMessage, response: ServerResponse) => void)
  dispose: () => void
  attachWebSocket: (server: ReturnType<typeof createHttpServer>) => void
}

export type LocalMuxServer = {
  url: string
  port: number
  stop: () => Promise<void>
}

export type LocalMuxServerOptions = {
  port?: number
  createServer?: () => BridgeServer
}

export async function startLocalMuxServer(
  options: LocalMuxServerOptions = {},
): Promise<LocalMuxServer> {
  const codexCommand = resolveCodexCommand()
  if (codexCommand) process.env.CODEXUI_CODEX_COMMAND = codexCommand

  const bridge = options.createServer?.() ?? createCodexServer()
  const server = createHttpServer(bridge.app)
  bridge.attachWebSocket(server)

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening)
      reject(error)
    }
    const onListening = () => {
      server.off('error', onError)
      resolve()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(options.port ?? 0, '127.0.0.1')
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    server.close()
    bridge.dispose()
    throw new Error('Codex Mux could not resolve its local server address')
  }

  process.env.CODEXUI_SERVER_PORT = String(address.port)
  let stopped = false

  return {
    url: `http://127.0.0.1:${String(address.port)}`,
    port: address.port,
    stop: async () => {
      if (stopped) return
      stopped = true
      await new Promise<void>((resolve) => server.close(() => resolve()))
      bridge.dispose()
    },
  }
}
