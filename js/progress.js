import { SCENARIOS } from './scenarios.js';

const KEY = 'defend-system-v2';
const fresh = () => ({ version: 1, completed: {}, lang: 'en', muted: true, reduced: false });

export function loadProgress(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return { data: fresh(), warning: null };
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.version !== 1 || !data.completed || Array.isArray(data.completed) ||
        typeof data.completed !== 'object' || !['en', 'ja'].includes(data.lang) ||
        typeof data.muted !== 'boolean' || typeof data.reduced !== 'boolean' ||
        Object.entries(data.completed).some(([id, hp]) => !SCENARIOS.some((s) => s.id === id) || !Number.isInteger(hp) || hp < 1 || hp > 20)) {
      return { data: fresh(), warning: 'storageInvalid' };
    }
    return { data, warning: null };
  } catch (error) {
    return { data: fresh(), warning: error instanceof SyntaxError ? 'storageInvalid' : 'storageUnavailable' };
  }
}

export function saveProgress(storage, data) {
  try { storage.setItem(KEY, JSON.stringify(data)); return null; }
  catch { return 'saveFailed'; }
}
