import { readMemory } from './memory.mjs';

export function createJournalArchive(database) {
  let connection;
  const initialized = new Set();

  function open() {
    connection ||= new Promise((resolve, reject) => {
      if (!database) return reject(new Error('Journal storage is unavailable'));
      const request = database.open('street-voice-journal', 1);
      request.onupgradeneeded = () => {
        const entries = request.result.createObjectStore('turns', { keyPath: ['profile', 'id'] });
        entries.createIndex('profile', 'profile');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Journal storage is blocked'));
    });
    return connection;
  }

  return {
    async append(profile, journal) {
      const db = await open();
      const entries = initialized.has(profile) ? journal.slice(-1) : journal;
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('turns', 'readwrite');
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
        for (const entry of entries) transaction.objectStore('turns').put({ ...entry, profile });
      });
      initialized.add(profile);
    },
    async history(profile, recent) {
      const db = await open();
      const earlier = await new Promise((resolve, reject) => {
        const store = db.transaction('turns').objectStore('turns');
        const request = store.index('profile').getAll(profile);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const events = new Map();
      for (const entry of [...earlier, ...recent]) {
        const [event] = readMemory({ journal: [entry] }).journal;
        if (event) events.set(event.id, event);
      }
      return [...events.values()].sort((a, b) => a.at.localeCompare(b.at) || a.sequence - b.sequence);
    },
  };
}
