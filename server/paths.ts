import fs from 'fs';
import path from 'path';

export function resolveBookRootDir(): string {
  const envDir = process.env.BOOKS_DATA_DIR?.trim();
  if (envDir) {
    try {
      const resolvedEnv = path.resolve(envDir);
      if (!fs.existsSync(resolvedEnv)) {
        fs.mkdirSync(resolvedEnv, { recursive: true });
      }
      fs.accessSync(resolvedEnv, fs.constants.W_OK);
      return resolvedEnv;
    } catch {
      // If BOOKS_DATA_DIR is not writable or cannot be created, fallback to local ./book
    }
  }

  const defaultDir = path.resolve(process.cwd(), 'book');
  try {
    if (!fs.existsSync(defaultDir)) {
      fs.mkdirSync(defaultDir, { recursive: true });
    }
    fs.accessSync(defaultDir, fs.constants.W_OK);
    return defaultDir;
  } catch {
    // Fallback
  }
  return defaultDir;
}
