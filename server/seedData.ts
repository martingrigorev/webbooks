import fs from 'fs';
import path from 'path';
import type { Book, LibrarySnapshot } from '../src/types.ts';
import { parseFb2Buffer, parseMobiBuffer, parsePdfBuffer } from './ebookParsers.ts';
import { parseEpubBuffer } from './epubUtils.ts';

export function createInitialSnapshot(): LibrarySnapshot {
  return {
    profiles: [
      {
        id: 'profile-alex',
        name: 'Alex',
        avatarColor: '#2563EB',
        createdAt: new Date().toISOString(),
        dailyGoalMinutes: 30,
      },
    ],
    collections: [],
    fonts: [
      {
        id: 'font-georgia',
        name: 'Georgia Classic',
        family: 'Georgia, "Times New Roman", serif',
        format: 'builtin',
        fileSizeBytes: 142800,
        isBuiltin: true,
        addedAt: '2026-01-10T08:00:00.000Z',
      },
      {
        id: 'font-charter',
        name: 'Charter Book',
        family: '"Charter", "Bitstream Charter", Georgia, serif',
        format: 'builtin',
        fileSizeBytes: 189400,
        isBuiltin: true,
        addedAt: '2026-01-10T08:05:00.000Z',
      },
      {
        id: 'font-palatino',
        name: 'Palatino Antiqua',
        family: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
        format: 'builtin',
        fileSizeBytes: 164200,
        isBuiltin: true,
        addedAt: '2026-01-10T08:10:00.000Z',
      },
      {
        id: 'font-system-sans',
        name: 'System Sans',
        family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        format: 'builtin',
        fileSizeBytes: 128000,
        isBuiltin: true,
        addedAt: '2026-01-10T08:15:00.000Z',
      },
      {
        id: 'font-mono',
        name: 'System Mono',
        family: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        format: 'builtin',
        fileSizeBytes: 118500,
        isBuiltin: true,
        addedAt: '2026-01-10T08:20:00.000Z',
      },
    ],
    books: [],
    progress: [],
  };
}

function getSeedDir(): string {
  const cwdTmp = path.resolve(process.cwd(), 'tmp');
  if (fs.existsSync(cwdTmp)) return cwdTmp;
  return '/app/tmp';
}

export async function importDefaultBooksFromTmp(
  snapshot: LibrarySnapshot,
  saveFile: (filename: string, buffer: Buffer) => string
): Promise<number> {
  const seedDir = getSeedDir();
  if (!fs.existsSync(seedDir)) {
    return 0;
  }

  const entries = fs
    .readdirSync(seedDir)
    .filter((name) => {
      const fullPath = path.join(seedDir, name);
      try {
        if (!fs.statSync(fullPath).isFile()) return false;
      } catch {
        return false;
      }
      return /\.(epub|fb2|fb2\.zip|mobi|prc|azw|pdf)$/i.test(name);
    })
    .sort((a, b) => a.localeCompare(b));

  if (entries.length === 0) {
    return 0;
  }

  const seenHashes = new Set(snapshot.books.map((b) => b.documentHash));
  const adminUserId = snapshot.users?.find((u) => u.role === 'admin')?.id || 'user-admin';
  let added = 0;

  for (const filename of entries) {
    const fullPath = path.join(seedDir, filename);
    const lower = filename.toLowerCase();

    try {
      const buffer = fs.readFileSync(fullPath);
      const now = new Date().toISOString();

      let book: Book | null = null;

      if (lower.endsWith('.epub')) {
        const parsed = await parseEpubBuffer(buffer, filename);
        if (seenHashes.has(parsed.documentHash)) continue;

        const id = `book-default-${parsed.documentHash.slice(0, 10)}`;
        saveFile(`${id}.epub`, buffer);
        let coverUrl = '';
        if (parsed.coverBuffer) {
          const coverFile = saveFile(`${id}-cover.${parsed.coverExt || 'jpg'}`, parsed.coverBuffer);
          coverUrl = `/api/files/${coverFile}`;
        }

        book = {
          id,
          title: parsed.title,
          author: parsed.author,
          description: parsed.description,
          coverUrl,
          coverAccent: '#27272A',
          format: 'EPUB',
          fileSizeBytes: buffer.length,
          language: parsed.language || 'en',
          publisher: parsed.publisher,
          publishedYear: parsed.publishedYear,
          isbn: parsed.isbn,
          series: parsed.series,
          seriesIndex: parsed.seriesIndex,
          tags: parsed.tags,
          collectionIds: [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: 'epub',
          ownerId: adminUserId,
        };
      } else if (lower.endsWith('.fb2') || lower.endsWith('.fb2.zip')) {
        const parsed = await parseFb2Buffer(buffer, filename);
        if (seenHashes.has(parsed.documentHash)) continue;

        const id = `book-default-${parsed.documentHash.slice(0, 10)}`;
        const ext = lower.endsWith('.fb2.zip') ? 'fb2.zip' : 'fb2';
        saveFile(`${id}.${ext}`, buffer);
        let coverUrl = '';
        if (parsed.coverBuffer) {
          const coverFile = saveFile(`${id}-cover.${parsed.coverExt || 'jpg'}`, parsed.coverBuffer);
          coverUrl = `/api/files/${coverFile}`;
        }

        book = {
          id,
          title: parsed.title,
          author: parsed.author,
          description: parsed.description,
          coverUrl,
          coverAccent: '#3F3F46',
          format: 'FB2',
          fileSizeBytes: buffer.length,
          language: parsed.language || 'en',
          publisher: parsed.publisher,
          publishedYear: parsed.publishedYear,
          isbn: parsed.isbn,
          series: parsed.series,
          seriesIndex: parsed.seriesIndex,
          tags: parsed.tags,
          collectionIds: [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: ext,
          ownerId: adminUserId,
        };
      } else if (lower.endsWith('.mobi') || lower.endsWith('.prc') || lower.endsWith('.azw')) {
        const parsed = parseMobiBuffer(buffer, filename);
        if (seenHashes.has(parsed.documentHash)) continue;

        const id = `book-default-${parsed.documentHash.slice(0, 10)}`;
        const ext = lower.endsWith('.azw') ? 'azw' : lower.endsWith('.prc') ? 'prc' : 'mobi';
        saveFile(`${id}.${ext}`, buffer);
        let coverUrl = '';
        if (parsed.coverBuffer) {
          const coverFile = saveFile(`${id}-cover.${parsed.coverExt || 'jpg'}`, parsed.coverBuffer);
          coverUrl = `/api/files/${coverFile}`;
        }

        book = {
          id,
          title: parsed.title,
          author: parsed.author,
          description: parsed.description,
          coverUrl,
          coverAccent: '#52525B',
          format: 'MOBI',
          fileSizeBytes: buffer.length,
          language: parsed.language || 'en',
          publisher: parsed.publisher,
          isbn: parsed.isbn,
          tags: parsed.tags,
          collectionIds: [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: ext,
          ownerId: adminUserId,
        };
      } else if (lower.endsWith('.pdf')) {
        const parsed = parsePdfBuffer(buffer, filename);
        if (seenHashes.has(parsed.documentHash)) continue;

        const id = `book-default-${parsed.documentHash.slice(0, 10)}`;
        saveFile(`${id}.pdf`, buffer);

        book = {
          id,
          title: parsed.title,
          author: parsed.author,
          description: parsed.description,
          coverUrl: '',
          coverAccent: '#18181B',
          format: 'PDF',
          fileSizeBytes: buffer.length,
          language: parsed.language || 'en',
          tags: parsed.tags,
          collectionIds: [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: 'pdf',
          ownerId: adminUserId,
        };
      }

      if (book) {
        seenHashes.add(book.documentHash);
        snapshot.books.push(book);
        added += 1;
      }
    } catch (err) {
      console.warn(`[WebBooks] Failed to seed default book ${filename}:`, err);
    }
  }

  return added;
}
