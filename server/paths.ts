import fs from 'fs';
import path from 'path';

export function resolveBookRootDir(): string {
  const envDir = process.env.BOOKS_DATA_DIR?.trim();
  if (envDir) return path.resolve(envDir);
  if (fs.existsSync('/book')) {
    try {
      fs.accessSync('/book', fs.constants.W_OK);
      return '/book';
    } catch {
      // Fallback to ./book when /book is not writable
    }
  }
  return path.resolve(process.cwd(), 'book');
}
