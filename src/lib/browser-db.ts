'use client';

import type { StoreGraphSnapshot } from '@/types/storegraph';

const DB_NAME = 'storegraph-chrome-db';
const DB_VERSION = 1;
const STORE_NAME = 'latest_store';
const CURRENT_KEY = 'current';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

/**
 * Stores ONLY the single latest analyzed store snapshot in Chrome's IndexedDB.
 * Every new store analysis overwrites the previous record under key `'current'`.
 */
export async function saveLatestStoreToChromeDB(
  snapshot: StoreGraphSnapshot
): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    store.put(snapshot, CURRENT_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save store snapshot.'));
    };
  });
}

export async function loadLatestStoreFromChromeDB(): Promise<StoreGraphSnapshot | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(CURRENT_KEY);
      req.onsuccess = () => resolve((req.result as StoreGraphSnapshot | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read store snapshot.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function clearLatestStoreFromChromeDB(): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to clear IndexedDB.'));
      };
    });
  } catch {
    // ignore
  }
}
