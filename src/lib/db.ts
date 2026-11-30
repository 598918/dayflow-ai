import type { GeneratedApp } from '../types'

const DATABASE_NAME = 'dayflow-ai-workspace'
const DATABASE_VERSION = 1
const APP_STORE = 'generated-app'
const DATA_STORE = 'app-data'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(APP_STORE)) database.createObjectStore(APP_STORE)
      if (!database.objectStoreNames.contains(DATA_STORE)) database.createObjectStore(DATA_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function read<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(storeName, 'readonly').objectStore(storeName).get(key)
    request.onsuccess = () => {
      database.close()
      resolve(request.result as T | undefined)
    }
    request.onerror = () => {
      database.close()
      reject(request.error)
    }
  })
}

async function write(storeName: string, key: IDBValidKey, value: unknown): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite')
    transaction.objectStore(storeName).put(value, key)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error)
    }
  })
}

export async function loadGeneratedApp(): Promise<GeneratedApp | undefined> {
  return read<GeneratedApp>(APP_STORE, 'current')
}

export async function saveGeneratedApp(app: GeneratedApp): Promise<void> {
  return write(APP_STORE, 'current', app)
}

export async function loadAppData<T>(appId: string, key: string): Promise<T | undefined> {
  return read<T>(DATA_STORE, [appId, key])
}

export async function saveAppData(appId: string, key: string, value: unknown): Promise<void> {
  if (JSON.stringify(value).length > 750_000) throw new Error('应用数据超过 750 KB 限制')
  return write(DATA_STORE, [appId, key], value)
}
