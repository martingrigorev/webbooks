import fs from 'fs';
import path from 'path';
import type { LibrarySnapshot } from '../src/types.ts';
import { ensureAdminBootstrap } from './auth.ts';
import { resolveBookRootDir } from './paths.ts';
import { createInitialSnapshot, importDefaultBooksFromTmp } from './seedData.ts';

const BOOK_DIR = resolveBookRootDir();
const FILES_DIR = path.join(BOOK_DIR, 'files');
const DB_PATH = path.join(BOOK_DIR, 'books-db.json');

let cachedSnapshot: LibrarySnapshot | null = null;

function ensureDirs(): void {
  if (!fs.existsSync(BOOK_DIR)) {
    fs.mkdirSync(BOOK_DIR, { recursive: true });
  }
  if (!fs.existsSync(FILES_DIR)) {
    fs.mkdirSync(FILES_DIR, { recursive: true });
  }
}

function resolveConfinedFile(filename: string): string | null {
  ensureDirs();
  const baseName = path.basename(filename);
  const resolved = path.resolve(FILES_DIR, baseName);
  if (!resolved.startsWith(FILES_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function getStoragePaths(): { rootDir: string; filesDir: string; dbPath: string } {
  ensureDirs();
  return { rootDir: BOOK_DIR, filesDir: FILES_DIR, dbPath: DB_PATH };
}

export function getFilesDir(): string {
  ensureDirs();
  return FILES_DIR;
}

const PRELOADED_DIR = path.resolve(process.cwd(), 'server', 'preloaded-seed');

function restoreFromPreloadedSeed(): LibrarySnapshot | null {
  const preloadedDbPath = path.join(PRELOADED_DIR, 'books-db.json');
  const preloadedFilesDir = path.join(PRELOADED_DIR, 'files');
  if (!fs.existsSync(preloadedDbPath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(preloadedDbPath, 'utf-8');
    const snapshot = JSON.parse(raw) as LibrarySnapshot;
    ensureDirs();
    if (fs.existsSync(preloadedFilesDir)) {
      for (const entry of fs.readdirSync(preloadedFilesDir)) {
        const srcPath = path.join(preloadedFilesDir, entry);
        const dstPath = resolveConfinedFile(entry);
        if (dstPath && fs.statSync(srcPath).isFile()) {
          fs.copyFileSync(srcPath, dstPath);
        }
      }
    }
    ensureAdminBootstrap(snapshot);
    return snapshot;
  } catch (err) {
    console.warn('[WebBooks] Failed to restore preloaded-seed:', err);
    return null;
  }
}

function syncPreloadedFilesIfMissing(): void {
  const preloadedFilesDir = path.join(PRELOADED_DIR, 'files');
  if (!fs.existsSync(preloadedFilesDir)) return;
  try {
    for (const entry of fs.readdirSync(preloadedFilesDir)) {
      const dstPath = resolveConfinedFile(entry);
      if (dstPath && !fs.existsSync(dstPath)) {
        const srcPath = path.join(preloadedFilesDir, entry);
        if (fs.statSync(srcPath).isFile()) {
          fs.copyFileSync(srcPath, dstPath);
        }
      }
    }
  } catch (err) {
    console.warn('[WebBooks] Warning during file sync:', err);
  }
}

export async function initializeStorage(): Promise<LibrarySnapshot> {
  if (cachedSnapshot) {
    ensureAdminBootstrap(cachedSnapshot);
    return cachedSnapshot;
  }
  ensureDirs();
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      cachedSnapshot = JSON.parse(raw) as LibrarySnapshot;
      ensureAdminBootstrap(cachedSnapshot);
      syncPreloadedFilesIfMissing();
      return cachedSnapshot;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  const preloaded = restoreFromPreloadedSeed();
  if (preloaded) {
    saveSnapshot(preloaded);
    console.log(`[WebBooks] Loaded ${preloaded.books.length} preloaded book(s)`);
    return preloaded;
  }
  const initial = createInitialSnapshot();
  ensureAdminBootstrap(initial);
  const seededCount = await importDefaultBooksFromTmp(initial, saveUploadedFile);
  if (seededCount > 0) {
    console.log(`[WebBooks] Seeded ${seededCount} default book(s) from tmp/`);
  }
  saveSnapshot(initial);
  return initial;
}

export function getSnapshot(): LibrarySnapshot {
  if (cachedSnapshot) {
    ensureAdminBootstrap(cachedSnapshot);
    return cachedSnapshot;
  }
  ensureDirs();
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      cachedSnapshot = JSON.parse(raw) as LibrarySnapshot;
      ensureAdminBootstrap(cachedSnapshot);
      return cachedSnapshot;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  cachedSnapshot = createInitialSnapshot();
  ensureAdminBootstrap(cachedSnapshot);
  saveSnapshot(cachedSnapshot);
  return cachedSnapshot;
}

export function saveSnapshot(snapshot: LibrarySnapshot): void {
  ensureDirs();
  cachedSnapshot = snapshot;
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function wipeAllData(): LibrarySnapshot {
  ensureDirs();
  const current = getSnapshot();
  ensureAdminBootstrap(current);

  for (const file of listStoredFiles()) {
    deleteUploadedFile(file);
  }

  const users = current.users || [];
  const primaryProfiles = users.map((u) => {
    const existing = current.profiles.find((p) => p.id === u.profileId);
    if (existing) return existing;
    return {
      id: u.profileId,
      name: u.displayName || u.username,
      avatarColor: u.role === 'admin' ? '#2563EB' : '#525252',
      createdAt: u.createdAt || new Date().toISOString(),
      dailyGoalMinutes: 30,
      ownerId: u.id,
    };
  });

  const builtinFonts = current.fonts.filter((f) => f.isBuiltin);
  const wiped: LibrarySnapshot = {
    books: [],
    profiles:
      primaryProfiles.length > 0
        ? primaryProfiles
        : createInitialSnapshot().profiles.slice(0, 1),
    collections: [],
    progress: [],
    fonts: builtinFonts.length > 0 ? builtinFonts : createInitialSnapshot().fonts,
    users,
    adminConfigured: current.adminConfigured,
    shareLinks: [],
    appName: current.appName,
  };

  saveSnapshot(wiped);
  return wiped;
}

export function saveUploadedFile(filename: string, buffer: Buffer): string {
  const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fullPath = resolveConfinedFile(safeName);
  if (!fullPath) {
    throw new Error('Invalid file path');
  }
  fs.writeFileSync(fullPath, buffer);
  return safeName;
}

export function getConfinedFilePath(filename: string): string | null {
  const fullPath = resolveConfinedFile(filename);
  if (!fullPath || !fs.existsSync(fullPath)) return null;
  try {
    return fs.statSync(fullPath).isFile() ? fullPath : null;
  } catch {
    return null;
  }
}

export function readUploadedFile(filename: string): Buffer | null {
  const fullPath = resolveConfinedFile(filename);
  if (!fullPath || !fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export function deleteUploadedFile(filename: string): void {
  const fullPath = resolveConfinedFile(filename);
  if (fullPath && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

export function listStoredFiles(): string[] {
  ensureDirs();
  return fs.readdirSync(FILES_DIR).filter((entry) => {
    if (entry.startsWith('.')) return false;
    const fullPath = resolveConfinedFile(entry);
    return Boolean(fullPath && fs.statSync(fullPath).isFile());
  });
}

export function restoreFullBackup(
  snapshot: LibrarySnapshot,
  files: Array<{ name: string; buffer: Buffer }>
): { filesRestored: number } {
  ensureDirs();
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const stagingDir = path.resolve(BOOK_DIR, `files-staging-${suffix}`);
  const prevBackupDir = path.resolve(BOOK_DIR, `files-prev-${suffix}`);
  fs.mkdirSync(stagingDir, { recursive: true });

  let filesRestored = 0;
  try {
    for (const file of files) {
      const baseName = path.basename(file.name);
      if (
        !baseName ||
        baseName === '.' ||
        baseName === '..' ||
        file.name.includes('..') ||
        file.name.includes('/') ||
        file.name.includes('\\')
      ) {
        continue;
      }
      const targetPath = path.resolve(stagingDir, baseName);
      if (!targetPath.startsWith(stagingDir + path.sep)) {
        continue;
      }
      fs.writeFileSync(targetPath, file.buffer);
      filesRestored += 1;
    }

    ensureAdminBootstrap(snapshot);

    let movedOld = false;
    if (fs.existsSync(FILES_DIR)) {
      fs.renameSync(FILES_DIR, prevBackupDir);
      movedOld = true;
    }

    try {
      fs.renameSync(stagingDir, FILES_DIR);
      saveSnapshot(snapshot);
    } catch (swapErr) {
      if (movedOld && fs.existsSync(prevBackupDir) && !fs.existsSync(FILES_DIR)) {
        fs.renameSync(prevBackupDir, FILES_DIR);
      }
      throw swapErr;
    }

    if (movedOld && fs.existsSync(prevBackupDir)) {
      fs.rmSync(prevBackupDir, { recursive: true, force: true });
    }
    return { filesRestored };
  } catch (err) {
    if (fs.existsSync(stagingDir)) {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }
    throw err;
  }
}
