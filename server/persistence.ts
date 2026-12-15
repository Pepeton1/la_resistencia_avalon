import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SNAPSHOT_FILE = path.join(DATA_DIR, 'rooms-snapshot.json');

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function saveRoomsSnapshot(roomsObj: Record<string, unknown>): void {
  try {
    ensureDataDir();
    const tmpFile = `${SNAPSHOT_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(roomsObj), 'utf8');
    fs.renameSync(tmpFile, SNAPSHOT_FILE);
  } catch (err) {
    console.error('Failed to persist rooms snapshot:', err);
  }
}

export function loadRoomsSnapshot<T>(): Record<string, T> {
  try {
    if (!fs.existsSync(SNAPSHOT_FILE)) {
      return {};
    }
    const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf8');
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw) as Record<string, T>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    console.error('Failed to load rooms snapshot:', err);
    return {};
  }
}
