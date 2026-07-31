export {}

declare global {
  interface Window {
    codexMuxNative?: {
      loadState: () => Promise<string | null>
      saveState: (serialized: string) => Promise<void>
    }
  }
}
