import {
  initAuthCreds,
  type AuthenticationState,
  type SignalDataSet,
  type SignalDataTypeMap,
  type SignalKeyStore,
} from 'baileys'

export interface MemoryAuth {
  readonly state: AuthenticationState
  wipe(): void
}

export function memoryAuth(): MemoryAuth {
  const data = new Map<string, unknown>()
  const keys: SignalKeyStore = {
    get<T extends keyof SignalDataTypeMap>(type: T, ids: string[]) {
      const out: { [id: string]: SignalDataTypeMap[T] } = {}
      for (const id of ids) {
        const value = data.get(`${type}:${id}`)
        if (value !== undefined) out[id] = value as SignalDataTypeMap[T]
      }
      return out
    },
    set(values: SignalDataSet) {
      for (const [type, entries] of Object.entries(values)) {
        for (const [id, value] of Object.entries(entries ?? {})) {
          if (value) data.set(`${type}:${id}`, value)
          else data.delete(`${type}:${id}`)
        }
      }
    },
    clear() {
      data.clear()
    },
  }
  const state: AuthenticationState = { creds: initAuthCreds(), keys }
  return {
    state,
    wipe() {
      data.clear()
      for (const key of Object.keys(state.creds)) Reflect.deleteProperty(state.creds, key)
    },
  }
}
