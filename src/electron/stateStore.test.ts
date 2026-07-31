import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { createStateStore } = require('../../electron/state-store.cjs') as {
  createStateStore: (userDataPath: string) => {
    load: () => Promise<string | null>
    save: (serialized: string) => Promise<void>
    statePath: string
  }
}

describe('native mux state store', () => {
  it('atomically persists workspace state outside the ephemeral web origin', async () => {
    const userDataPath = await mkdtemp(join(tmpdir(), 'codex-mux-state-'))
    const store = createStateStore(userDataPath)

    try {
      await expect(store.load()).resolves.toBeNull()
      await store.save('{"schemaVersion":1,"workspaces":[]}')
      await expect(store.load()).resolves.toBe('{"schemaVersion":1,"workspaces":[]}')
      await expect(readFile(store.statePath, 'utf8')).resolves.toBe(
        '{"schemaVersion":1,"workspaces":[]}',
      )
    } finally {
      await rm(userDataPath, { recursive: true, force: true })
    }
  })

  it('rejects non-string renderer payloads', async () => {
    const userDataPath = await mkdtemp(join(tmpdir(), 'codex-mux-state-'))
    const store = createStateStore(userDataPath)

    try {
      await expect(store.save(null as unknown as string)).rejects.toThrow(
        'Workspace state must be a string',
      )
    } finally {
      await rm(userDataPath, { recursive: true, force: true })
    }
  })
})
