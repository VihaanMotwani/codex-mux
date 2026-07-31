const fs = require('node:fs/promises')
const path = require('node:path')

function createStateStore(userDataPath) {
  const statePath = path.join(userDataPath, 'mux-state.json')
  const temporaryPath = `${statePath}.tmp`
  let pendingWrite = Promise.resolve()

  return {
    statePath,
    async load() {
      await pendingWrite.catch(() => {})
      try {
        return await fs.readFile(statePath, 'utf8')
      } catch (error) {
        if (error && error.code === 'ENOENT') return null
        throw error
      }
    },
    save(serialized) {
      if (typeof serialized !== 'string') {
        return Promise.reject(new TypeError('Workspace state must be a string'))
      }
      const write = pendingWrite
        .catch(() => {})
        .then(async () => {
          await fs.mkdir(userDataPath, { recursive: true })
          await fs.writeFile(temporaryPath, serialized, 'utf8')
          await fs.rename(temporaryPath, statePath)
        })
      pendingWrite = write
      return write
    },
  }
}

module.exports = { createStateStore }
