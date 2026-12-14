import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import JSZip from 'jszip';
import path from 'path';
import zlib from 'zlib';
import type {
  Book,
  Collection,
  FontAsset,
  InternetMetadataResult,
  LibrarySnapshot,
  Profile,
  ReadingProgress,
  ReadingStatus,
  ShareLink,
  ShareScope,
  UserAccount,
  UserRole,
} from './src/types.ts';
import {
  clearSessionCookie,
  createSessionToken,
  ensureAdminBootstrap,
  extractSessionUser,
  hashPassword,
  requireAdminMiddleware,
  requireAuthMiddleware,
  setSessionCookie,
  toPublicUser,
  verifyPassword,
} from './server/auth.ts';
import { parseFb2Buffer, parseMobiBuffer, parsePdfBuffer } from './server/ebookParsers.ts';
import { buildEpubBuffer, parseEpubBuffer } from './server/epubUtils.ts';
import { cleanMetadataDescription, cleanSingleLineMetadata, decodeEntities } from './server/textUtils.ts';
import {
  deleteUploadedFile,
  getConfinedFilePath,
  getSnapshot,
  getStoragePaths,
  initializeStorage,
  listStoredFiles,
  readUploadedFile,
  restoreFullBackup,
  saveSnapshot,
  saveUploadedFile,
  wipeAllData,
} from './server/store.ts';

function resolveServerPort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const cliPort = Number(process.argv[portArgIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return process.env.NODE_ENV === 'production' ? 3026 : 3000;
}

const PORT = resolveServerPort();

function getAdminUserIds(snapshot: LibrarySnapshot): Set<string> {
  return new Set((snapshot.users || []).filter((u) => u.role === 'admin').map((u) => u.id));
}

function userHasAdminLibrary(user: UserAccount): boolean {
  return user.role === 'admin' ? user.sharesAdminLibrary !== false : Boolean(user.sharesAdminLibrary);
}

function isAdminOwnedBook(book: Book, adminIds: Set<string>): boolean {
  return !book.ownerId || adminIds.has(book.ownerId);
}

function canUserAccessBook(user: UserAccount, book: Book, snapshot: LibrarySnapshot): boolean {
  if (book.hiddenByUserIds?.includes(user.id)) return false;
  if (book.ownerId === user.id) return true;
  const adminIds = getAdminUserIds(snapshot);
  if (isAdminOwnedBook(book, adminIds)) {
    return userHasAdminLibrary(user);
  }
  return false;
}

function canUserManageBook(user: UserAccount, book: Book, snapshot: LibrarySnapshot): boolean {
  if (book.ownerId === user.id) return true;
  const adminIds = getAdminUserIds(snapshot);
  return user.role === 'admin' && isAdminOwnedBook(book, adminIds);
}

function canUserAccessCollection(
  user: UserAccount,
  col: Collection,
  snapshot: LibrarySnapshot
): boolean {
  if (col.ownerId === user.id) return true;
  const adminIds = getAdminUserIds(snapshot);
  if (!col.ownerId || adminIds.has(col.ownerId)) {
    return userHasAdminLibrary(user);
  }
  return false;
}

function canUserManageCollection(
  user: UserAccount,
  col: Collection,
  snapshot: LibrarySnapshot
): boolean {
  if (col.ownerId === user.id) return true;
  const adminIds = getAdminUserIds(snapshot);
  return user.role === 'admin' && (!col.ownerId || adminIds.has(col.ownerId));
}

function canUserAccessProfile(user: UserAccount, profile: Profile): boolean {
  if (profile.id === user.profileId) return true;
  if (profile.ownerId === user.id) return true;
  if (!profile.ownerId && user.role === 'admin') return true;
  return false;
}

function getBookBinaryFilenames(book: Book): string[] {
  if (!book.hasUploadedBinary) return [];
  const binaryId = book.binaryBookId || book.id;
  const exts = book.storedFileExt
    ? [book.storedFileExt]
    : ['epub', 'fb2', 'fb2.zip', 'mobi', 'prc', 'azw', 'pdf'];
  return exts.map((ext) => `${binaryId}.${ext}`);
}

function isFilenameReferenced(snapshot: LibrarySnapshot, filename: string): boolean {
  const apiUrl = `/api/files/${filename}`;
  for (const book of snapshot.books) {
    if (book.coverUrl === apiUrl) return true;
    if (getBookBinaryFilenames(book).includes(filename)) return true;
  }
  for (const col of snapshot.collections) {
    if (col.coverUrl === apiUrl) return true;
  }
  for (const font of snapshot.fonts) {
    if (font.cssUrl === apiUrl) return true;
  }
  return false;
}

function deleteFileIfUnused(snapshot: LibrarySnapshot, filename: string): void {
  if (!filename) return;
  const clean = path.basename(filename);
  if (!isFilenameReferenced(snapshot, clean)) {
    deleteUploadedFile(clean);
  }
}

function resolveBookCoverBuffer(book: Book): Buffer | undefined {
  if (!book.coverUrl) return undefined;
  if (book.coverUrl.startsWith('/api/files/')) {
    const file = book.coverUrl.replace('/api/files/', '');
    return readUploadedFile(file) || undefined;
  }
  if (book.coverUrl.startsWith('/src/assets/')) {
    const assetsRoot = path.resolve(process.cwd(), 'src', 'assets');
    const localPath = path.resolve(process.cwd(), book.coverUrl.replace(/^\//, ''));
    if (localPath.startsWith(assetsRoot + path.sep) && fs.existsSync(localPath)) {
      return fs.readFileSync(localPath);
    }
  }
  return undefined;
}

function stripBookChapters(book: Book): Book {
  return {
    ...book,
    chapters: (book.chapters || []).map((ch) => ({
      id: ch.id,
      title: ch.title,
      content: '',
    })),
  };
}

function sanitizePublicSnapshot(authUser?: UserAccount) {
  const snapshot = getSnapshot();
  if (!authUser) {
    return {
      books: snapshot.books.map(stripBookChapters),
      profiles: snapshot.profiles.map((p) => ({
        id: p.id,
        name: p.name,
        avatarColor: p.avatarColor,
        createdAt: p.createdAt,
        dailyGoalMinutes: p.dailyGoalMinutes,
        ownerId: p.ownerId,
      })),
      collections: snapshot.collections,
      progress: snapshot.progress,
      fonts: snapshot.fonts,
      appName: snapshot.appName || 'WebBooks',
    };
  }

  const accessibleCollections = snapshot.collections.filter((c) =>
    canUserAccessCollection(authUser, c, snapshot)
  );
  const accessibleColIds = new Set(accessibleCollections.map((c) => c.id));

  const accessibleBooks = snapshot.books
    .filter((b) => canUserAccessBook(authUser, b, snapshot))
    .map((b) =>
      stripBookChapters({
        ...b,
        collectionIds: b.collectionIds.filter((cid) => accessibleColIds.has(cid)),
      })
    );
  const accessibleBookIds = new Set(accessibleBooks.map((b) => b.id));

  const accessibleProfiles = snapshot.profiles
    .filter((p) => canUserAccessProfile(authUser, p))
    .map((p) => ({
      id: p.id,
      name: p.name,
      avatarColor: p.avatarColor,
      createdAt: p.createdAt,
      dailyGoalMinutes: p.dailyGoalMinutes,
      ownerId: p.ownerId,
    }));
  const accessibleProfileIds = new Set(accessibleProfiles.map((p) => p.id));
  if (authUser.profileId) {
    accessibleProfileIds.add(authUser.profileId);
  }
  accessibleProfileIds.add(authUser.id);

  const accessibleProgress = snapshot.progress.filter(
    (pr) => accessibleProfileIds.has(pr.profileId) && accessibleBookIds.has(pr.bookId)
  );

  return {
    books: accessibleBooks,
    profiles: accessibleProfiles,
    collections: accessibleCollections,
    progress: accessibleProgress,
    fonts: snapshot.fonts,
    appName: snapshot.appName || 'WebBooks',
  };
}

async function startServer() {
  await initializeStorage();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '50mb' }));

  // Lightweight async gzip compression for JSON API responses over slow connections
  app.use('/api', (req, res, next) => {
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (!/\bgzip\b/i.test(acceptEncoding)) {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.headersSent) return origJson(body);
      try {
        const jsonStr = JSON.stringify(body);
        if (!jsonStr || jsonStr.length < 1024) {
          return origJson(body);
        }
        zlib.gzip(Buffer.from(jsonStr, 'utf-8'), { level: 6 }, (err, compressed) => {
          if (err || res.headersSent) {
            if (!res.headersSent) origJson(body);
            return;
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Length', String(compressed.length));
          res.send(compressed);
        });
        return res;
      } catch {
        return origJson(body);
      }
    }) as typeof res.json;
    next();
  });

  const requireAuth = requireAuthMiddleware(getSnapshot);

  // =========================================================================
  // Auth & User Management API
  // =========================================================================
  app.get('/api/auth/status', (_req, res) => {
    const snapshot = getSnapshot();
    const envOverride = Boolean(process.env.ADMIN_PASSWORD?.trim());
    res.json({
      adminConfigured: Boolean(snapshot.adminConfigured || envOverride),
      envAdminOverride: envOverride,
      userCount: snapshot.users?.length || 1,
      appName: snapshot.appName || 'WebBooks',
    });
  });

  // One-time first-start admin password setup (locked once claimed or env override set)
  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const snapshot = getSnapshot();
    ensureAdminBootstrap(snapshot);
    const envPass = process.env.ADMIN_PASSWORD?.trim();
    if (envPass || snapshot.adminConfigured) {
      res.status(409).json({ error: 'Administrator account is already configured' });
      return;
    }

    const { password } = req.body as { password?: string };
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const adminIdx = snapshot.users!.findIndex((u) => u.role === 'admin');
    if (adminIdx === -1) {
      res.status(500).json({ error: 'Admin account missing' });
      return;
    }

    snapshot.users![adminIdx].passwordHash = hashPassword(password);
    snapshot.users![adminIdx].mustChangePassword = false;
    snapshot.adminConfigured = true;
    saveSnapshot(snapshot);

    const adminUser = snapshot.users![adminIdx];
    const token = createSessionToken(adminUser);
    setSessionCookie(req, res, token);
    res.json({ token, user: toPublicUser(adminUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };
    if (!username?.trim() || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const snapshot = getSnapshot();
    ensureAdminBootstrap(snapshot);
    const normalized = username.trim().toLowerCase();
    const user = snapshot.users?.find((u) => u.username.toLowerCase() === normalized);
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const envAdminPass = process.env.ADMIN_PASSWORD?.trim();
    let valid = false;
    if (user.role === 'admin' && envAdminPass) {
      valid = password === envAdminPass;
    } else if (user.passwordHash) {
      valid = verifyPassword(password, user.passwordHash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = createSessionToken(user);
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: toPublicUser(user),
      mustChangePassword: user.mustChangePassword,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const snapshot = getSnapshot();
    const resolved = extractSessionUser(req, snapshot);
    if (!resolved) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user: toPublicUser(resolved.user) });
  });

  app.post('/api/auth/change-password', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters' });
      return;
    }

    const snapshot = getSnapshot();
    const idx = snapshot.users!.findIndex((u) => u.id === authUser.id);
    if (idx === -1) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const target = snapshot.users![idx];
    if (!target.mustChangePassword) {
      if (!currentPassword || !target.passwordHash || !verifyPassword(currentPassword, target.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect' });
        return;
      }
    }

    target.passwordHash = hashPassword(newPassword);
    target.mustChangePassword = false;
    if (target.role === 'admin') {
      snapshot.adminConfigured = true;
    }
    saveSnapshot(snapshot);
    const refreshedToken = createSessionToken(target);
    setSessionCookie(req, res, refreshedToken);
    res.json({ token: refreshedToken, user: toPublicUser(target) });
  });

  app.get('/api/users', requireAuth, requireAdminMiddleware, (_req, res) => {
    const snapshot = getSnapshot();
    ensureAdminBootstrap(snapshot);
    res.json({ users: (snapshot.users || []).map(toPublicUser) });
  });

  app.post('/api/users', requireAuth, requireAdminMiddleware, (req, res) => {
    const { username, displayName, role, password, mustChangePassword, sharesAdminLibrary } = req.body as {
      username?: string;
      displayName?: string;
      role?: UserRole;
      password?: string;
      mustChangePassword?: boolean;
      sharesAdminLibrary?: boolean;
    };

    if (!username?.trim() || !password || password.length < 6) {
      res.status(400).json({ error: 'Username and password (min 6 chars) are required' });
      return;
    }

    const snapshot = getSnapshot();
    ensureAdminBootstrap(snapshot);
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!cleanUsername) {
      res.status(400).json({ error: 'Invalid username format' });
      return;
    }
    if (snapshot.users!.some((u) => u.username.toLowerCase() === cleanUsername)) {
      res.status(409).json({ error: 'Username already exists' });
      return;
    }

    if (role === 'admin') {
      res.status(400).json({ error: 'Only one administrator is allowed; all new accounts must be readers' });
      return;
    }

    const userId = `user-${Date.now()}`;
    const userRole: UserRole = 'user';
    const profileId = `profile-${Date.now()}`;
    const newProfile: Profile = {
      id: profileId,
      name: (displayName || cleanUsername).trim(),
      avatarColor: '#525252',
      createdAt: new Date().toISOString(),
      dailyGoalMinutes: 30,
      ownerId: userId,
    };
    snapshot.profiles.push(newProfile);

    const created: UserAccount = {
      id: userId,
      username: cleanUsername,
      displayName: (displayName || cleanUsername).trim(),
      role: userRole,
      passwordHash: hashPassword(password),
      mustChangePassword: mustChangePassword !== undefined ? Boolean(mustChangePassword) : true,
      profileId,
      sharesAdminLibrary: Boolean(sharesAdminLibrary),
      createdAt: new Date().toISOString(),
    };

    snapshot.users!.push(created);
    saveSnapshot(snapshot);
    res.status(201).json({ user: toPublicUser(created), profile: newProfile });
  });

  app.patch('/api/users/:id', requireAuth, requireAdminMiddleware, (req, res) => {
    const snapshot = getSnapshot();
    const idx = snapshot.users?.findIndex((u) => u.id === req.params.id) ?? -1;
    if (idx === -1) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const { role, mustChangePassword, displayName, sharesAdminLibrary } = req.body as {
      role?: UserRole;
      mustChangePassword?: boolean;
      displayName?: string;
      sharesAdminLibrary?: boolean;
    };
    const target = snapshot.users![idx];
    if (role && role !== target.role) {
      res.status(400).json({
        error:
          role === 'admin'
            ? 'Only one administrator is allowed'
            : 'Cannot demote the administrator account',
      });
      return;
    }
    if (mustChangePassword !== undefined) target.mustChangePassword = Boolean(mustChangePassword);
    if (displayName?.trim()) target.displayName = displayName.trim();
    if (sharesAdminLibrary !== undefined && target.role !== 'admin') {
      target.sharesAdminLibrary = Boolean(sharesAdminLibrary);
    }
    saveSnapshot(snapshot);
    res.json({ user: toPublicUser(target) });
  });

  app.delete('/api/users/:id', requireAuth, requireAdminMiddleware, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    if (authUser.id === req.params.id) {
      res.status(400).json({ error: 'Cannot delete the currently signed-in account' });
      return;
    }
    const snapshot = getSnapshot();
    const target = snapshot.users?.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const adminCount = snapshot.users!.filter((u) => u.role === 'admin').length;
    if (target.role === 'admin' && adminCount <= 1) {
      res.status(400).json({ error: 'Cannot delete the last administrator' });
      return;
    }

    const filesToCheck: string[] = [];
    const removedProfileIds = new Set<string>(
      snapshot.profiles
        .filter((p) => p.ownerId === target.id || p.id === target.profileId)
        .map((p) => p.id)
    );
    const removedBookIds = new Set<string>(
      snapshot.books.filter((b) => b.ownerId === target.id).map((b) => b.id)
    );
    for (const book of snapshot.books) {
      if (book.ownerId === target.id) {
        if (book.coverUrl?.startsWith('/api/files/')) {
          filesToCheck.push(book.coverUrl.replace('/api/files/', ''));
        }
        filesToCheck.push(...getBookBinaryFilenames(book));
      }
    }
    const removedColIds = new Set<string>(
      snapshot.collections.filter((c) => c.ownerId === target.id).map((c) => c.id)
    );
    for (const col of snapshot.collections) {
      if (col.ownerId === target.id && col.coverUrl?.startsWith('/api/files/')) {
        filesToCheck.push(col.coverUrl.replace('/api/files/', ''));
      }
    }

    snapshot.users = snapshot.users!.filter((u) => u.id !== req.params.id);
    snapshot.profiles = snapshot.profiles.filter((p) => !removedProfileIds.has(p.id));
    snapshot.collections = snapshot.collections.filter((c) => !removedColIds.has(c.id));
    snapshot.books = snapshot.books
      .filter((b) => !removedBookIds.has(b.id))
      .map((b) => ({
        ...b,
        collectionIds: b.collectionIds.filter((cid) => !removedColIds.has(cid)),
        hiddenByUserIds: b.hiddenByUserIds?.filter((uid) => uid !== target.id),
      }));
    snapshot.progress = snapshot.progress.filter(
      (pr) => !removedProfileIds.has(pr.profileId) && !removedBookIds.has(pr.bookId)
    );

    for (const file of filesToCheck) {
      deleteFileIfUnused(snapshot, file);
    }

    saveSnapshot(snapshot);
    res.json({ deleted: true });
  });

  // =========================================================================
  // Core Books API (Protected by 30-day session auth & per-user library scope)
  // =========================================================================
  app.get('/api/snapshot', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    res.json(sanitizePublicSnapshot(authUser));
  });

  app.get('/api/books/:id/chapters', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const book = snapshot.books.find((b) => b.id === req.params.id);
    if (!book) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    if (!canUserAccessBook(authUser, book, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    res.json({ bookId: book.id, chapters: book.chapters || [] });
  });

  app.get('/api/files/:filename', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const safeName = path.basename(req.params.filename);
    const snapshot = getSnapshot();

    const apiPath = `/api/files/${safeName}`;
    const matchingBooks = snapshot.books.filter(
      (b) => b.coverUrl === apiPath || getBookBinaryFilenames(b).includes(safeName)
    );
    const matchingCols = snapshot.collections.filter((c) => c.coverUrl === apiPath);
    if (matchingBooks.length > 0 || matchingCols.length > 0) {
      const canBook = matchingBooks.some((b) => canUserAccessBook(authUser, b, snapshot));
      const canCol = matchingCols.some((c) => canUserAccessCollection(authUser, c, snapshot));
      if (!canBook && !canCol) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
    }

    const filePath = getConfinedFilePath(safeName);
    if (!filePath) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.ttf': 'font/ttf',
      '.otf': 'font/otf',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.epub': 'application/epub+zip',
      '.fb2': 'application/x-fictionbook+xml',
      '.mobi': 'application/x-mobipocket-ebook',
      '.pdf': 'application/pdf',
    };
    const isMediaAsset = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.ttf', '.otf', '.woff', '.woff2'].includes(ext);
    res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', isMediaAsset ? 'private, max-age=604800' : 'private, max-age=86400');
    res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'File not found' });
      }
    });
  });

  // Upload EPUB, FB2, MOBI, or PDF
  app.post('/api/books/upload', requireAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    try {
      const { filename, base64, title, author, description, series, seriesIndex, tags, collectionIds } =
        req.body as {
          filename: string;
          base64: string;
          title?: string;
          author?: string;
          description?: string;
          series?: string;
          seriesIndex?: number;
          tags?: string[];
          collectionIds?: string[];
        };

      if (!filename || !base64) {
        res.status(400).json({ error: 'Missing filename or file content' });
        return;
      }

      const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      const lower = filename.toLowerCase();
      const id = `book-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();

      let book: Book;
      if (lower.endsWith('.epub')) {
        const parsed = await parseEpubBuffer(buffer, filename);
        saveUploadedFile(`${id}.epub`, buffer);
        let coverUrl = '';
        if (parsed.coverBuffer) {
          const coverFile = saveUploadedFile(`${id}-cover.${parsed.coverExt || 'jpg'}`, parsed.coverBuffer);
          coverUrl = `/api/files/${coverFile}`;
        }
        book = {
          id,
          title: title?.trim() || parsed.title,
          author: author?.trim() || parsed.author,
          description: description?.trim() || parsed.description,
          coverUrl,
          coverAccent: '#27272A',
          format: 'EPUB',
          fileSizeBytes: buffer.length,
          language: parsed.language || 'en',
          publisher: parsed.publisher,
          publishedYear: parsed.publishedYear,
          isbn: parsed.isbn,
          series: series?.trim() || parsed.series,
          seriesIndex: seriesIndex ?? parsed.seriesIndex,
          tags: tags && tags.length > 0 ? tags : parsed.tags,
          collectionIds: collectionIds || [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: 'epub',
        };
      } else if (lower.endsWith('.fb2') || lower.endsWith('.fb2.zip')) {
        const parsed = await parseFb2Buffer(buffer, filename);
        const ext = lower.endsWith('.fb2.zip') ? 'fb2.zip' : 'fb2';
        saveUploadedFile(`${id}.${ext}`, buffer);
        let coverUrl = '';
        if (parsed.coverBuffer) {
          const coverFile = saveUploadedFile(`${id}-cover.${parsed.coverExt || 'jpg'}`, parsed.coverBuffer);
          coverUrl = `/api/files/${coverFile}`;
        }
        book = {
          id,
          title: title?.trim() || parsed.title,
          author: author?.trim() || parsed.author,
          description: description?.trim() || parsed.description,
          coverUrl,
          coverAccent: '#3F3F46',
          format: 'FB2',
          fileSizeBytes: buffer.length,
          language: parsed.language || 'ru',
          publisher: parsed.publisher,
          publishedYear: parsed.publishedYear,
          isbn: parsed.isbn,
          series: series?.trim() || parsed.series,
          seriesIndex: seriesIndex ?? parsed.seriesIndex,
          tags: tags && tags.length > 0 ? tags : parsed.tags,
          collectionIds: collectionIds || [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: ext,
        };
      } else if (lower.endsWith('.mobi') || lower.endsWith('.prc') || lower.endsWith('.azw')) {
        const parsed = parseMobiBuffer(buffer, filename);
        const ext = lower.endsWith('.azw') ? 'azw' : lower.endsWith('.prc') ? 'prc' : 'mobi';
        saveUploadedFile(`${id}.${ext}`, buffer);
        let coverUrl = '';
        if (parsed.coverBuffer) {
          const coverFile = saveUploadedFile(`${id}-cover.${parsed.coverExt || 'jpg'}`, parsed.coverBuffer);
          coverUrl = `/api/files/${coverFile}`;
        }
        book = {
          id,
          title: title?.trim() || parsed.title,
          author: author?.trim() || parsed.author,
          description: description?.trim() || parsed.description,
          coverUrl,
          coverAccent: '#52525B',
          format: 'MOBI',
          fileSizeBytes: buffer.length,
          language: parsed.language || 'en',
          publisher: parsed.publisher,
          isbn: parsed.isbn,
          series: series?.trim() || undefined,
          seriesIndex,
          tags: tags && tags.length > 0 ? tags : parsed.tags,
          collectionIds: collectionIds || [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: ext,
        };
      } else if (lower.endsWith('.pdf')) {
        const parsed = parsePdfBuffer(buffer, filename);
        saveUploadedFile(`${id}.pdf`, buffer);
        book = {
          id,
          title: title?.trim() || parsed.title,
          author: author?.trim() || parsed.author,
          description: description?.trim() || parsed.description,
          coverUrl: '',
          coverAccent: '#334155',
          format: 'PDF',
          fileSizeBytes: buffer.length,
          language: 'en',
          series: series?.trim() || undefined,
          seriesIndex,
          tags: tags && tags.length > 0 ? tags : parsed.tags,
          collectionIds: collectionIds || [],
          chapters: parsed.chapters,
          wordCount: parsed.wordCount,
          pageCount: parsed.pageCount,
          addedAt: now,
          updatedAt: now,
          documentHash: parsed.documentHash,
          hasUploadedBinary: true,
          storedFileExt: 'pdf',
        };
      } else {
        const hash = crypto.createHash('md5').update(buffer).digest('hex');
        const fallbackTitle = title?.trim() || filename.replace(/\.[^.]+$/, '');
        const textContent = buffer.toString('utf-8').slice(0, 60000);
        book = {
          id,
          title: fallbackTitle,
          author: author?.trim() || 'Unknown Author',
          description: description?.trim() || `${fallbackTitle} imported into Books.`,
          coverUrl: '',
          coverAccent: '#334155',
          format: 'EPUB',
          fileSizeBytes: buffer.length,
          language: 'en',
          series: series?.trim() || undefined,
          seriesIndex,
          tags: tags || [],
          collectionIds: collectionIds || [],
          chapters: [{ id: 'ch-1', title: fallbackTitle, content: textContent }],
          wordCount: Math.max(120, textContent.split(/\s+/).length),
          pageCount: Math.max(1, Math.round(textContent.split(/\s+/).length / 260)),
          addedAt: now,
          updatedAt: now,
          documentHash: hash,
        };
      }

      const snapshot = getSnapshot();
      const allowedColIds = new Set(
        snapshot.collections
          .filter((c) => canUserManageCollection(authUser, c, snapshot))
          .map((c) => c.id)
      );
      book.ownerId = authUser.id;
      book.collectionIds = (book.collectionIds || []).filter((cid) => allowedColIds.has(cid));

      snapshot.books = [book, ...snapshot.books];
      saveSnapshot(snapshot);
      res.status(201).json({ book });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Upload failed' });
    }
  });

  app.patch('/api/books/:id', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const index = snapshot.books.findIndex((b) => b.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }

    const existing = snapshot.books[index];
    if (!canUserAccessBook(authUser, existing, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const canManage = canUserManageBook(authUser, existing, snapshot);
    const body = req.body as Partial<Book> & { coverBase64?: string };

    if (!canManage) {
      // Shared admin books can still be linked/unlinked to the reader's own personal collections
      if (body.collectionIds !== undefined) {
        const accessibleCols = snapshot.collections.filter((c) =>
          canUserAccessCollection(authUser, c, snapshot)
        );
        const accessibleColIds = new Set(accessibleCols.map((c) => c.id));
        const manageableColIds = new Set(
          snapshot.collections
            .filter((c) => canUserManageCollection(authUser, c, snapshot))
            .map((c) => c.id)
        );
        const preservedOtherIds = existing.collectionIds.filter((cid) => !manageableColIds.has(cid));
        const nextUserOwnedIds = body.collectionIds.filter((cid) => manageableColIds.has(cid));
        const updatedBook: Book = {
          ...existing,
          collectionIds: Array.from(new Set([...preservedOtherIds, ...nextUserOwnedIds])),
          updatedAt: new Date().toISOString(),
        };
        snapshot.books[index] = updatedBook;
        saveSnapshot(snapshot);
        res.json({
          book: {
            ...updatedBook,
            collectionIds: updatedBook.collectionIds.filter((cid) => accessibleColIds.has(cid)),
          },
        });
        return;
      }
      res.status(403).json({ error: 'Only the book owner or administrator can edit metadata' });
      return;
    }

    const oldCoverFile =
      existing.coverUrl?.startsWith('/api/files/') ? path.basename(existing.coverUrl) : null;
    let nextCoverUrl = body.coverUrl !== undefined ? body.coverUrl : existing.coverUrl;
    if (body.coverBase64) {
      const mimeMatch = body.coverBase64.match(/^data:image\/(png|webp|gif|jpe?g);base64,/i);
      const extRaw = mimeMatch?.[1]?.toLowerCase() || 'jpg';
      const coverExt = extRaw === 'jpeg' ? 'jpg' : extRaw;
      const cleanBase64 = body.coverBase64.includes(',') ? body.coverBase64.split(',')[1] : body.coverBase64;
      const coverBuf = Buffer.from(cleanBase64, 'base64');
      const coverFilename = saveUploadedFile(`${existing.id}-cover-${Date.now()}.${coverExt}`, coverBuf);
      nextCoverUrl = `/api/files/${coverFilename}`;
    }

    const updated: Book = {
      ...existing,
      title: body.title !== undefined ? cleanSingleLineMetadata(body.title) || existing.title : existing.title,
      subtitle: body.subtitle !== undefined ? cleanSingleLineMetadata(body.subtitle) || undefined : existing.subtitle,
      author: body.author !== undefined ? cleanSingleLineMetadata(body.author) || existing.author : existing.author,
      description:
        body.description !== undefined ? cleanMetadataDescription(body.description) : existing.description,
      language: body.language !== undefined ? body.language : existing.language,
      publisher:
        body.publisher !== undefined ? cleanSingleLineMetadata(body.publisher) || undefined : existing.publisher,
      publishedYear: body.publishedYear !== undefined ? body.publishedYear : existing.publishedYear,
      isbn: body.isbn !== undefined ? body.isbn : existing.isbn,
      series: body.series !== undefined ? cleanSingleLineMetadata(body.series) || undefined : existing.series,
      seriesIndex: body.seriesIndex !== undefined ? body.seriesIndex : existing.seriesIndex,
      tags:
        body.tags !== undefined
          ? body.tags.map((tag) => cleanSingleLineMetadata(tag)).filter(Boolean)
          : existing.tags,
      collectionIds: body.collectionIds !== undefined ? body.collectionIds : existing.collectionIds,
      coverAccent: body.coverAccent !== undefined ? body.coverAccent : existing.coverAccent,
      coverUrl: nextCoverUrl,
      updatedAt: new Date().toISOString(),
    };

    snapshot.books[index] = updated;
    if (oldCoverFile && nextCoverUrl !== `/api/files/${oldCoverFile}`) {
      deleteFileIfUnused(snapshot, oldCoverFile);
    }
    saveSnapshot(snapshot);
    res.json({ book: updated });
  });

  app.delete('/api/books/:id', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const bookIndex = snapshot.books.findIndex((b) => b.id === req.params.id);
    if (bookIndex === -1) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    const book = snapshot.books[bookIndex];
    if (!canUserAccessBook(authUser, book, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    if (!canUserManageBook(authUser, book, snapshot)) {
      const hiddenSet = new Set(book.hiddenByUserIds || []);
      hiddenSet.add(authUser.id);
      snapshot.books[bookIndex] = {
        ...book,
        hiddenByUserIds: Array.from(hiddenSet),
      };
      saveSnapshot(snapshot);
      res.json({ deleted: true, hidden: true });
      return;
    }

    const oldCoverFile = book.coverUrl?.startsWith('/api/files/')
      ? book.coverUrl.replace('/api/files/', '')
      : '';
    const binaryFiles = getBookBinaryFilenames(book);
    snapshot.books = snapshot.books.filter((b) => b.id !== req.params.id);
    snapshot.progress = snapshot.progress.filter((p) => p.bookId !== req.params.id);
    if (snapshot.shareLinks) {
      snapshot.shareLinks = snapshot.shareLinks.filter(
        (s) => !(s.scope === 'book' && s.bookId === req.params.id)
      );
    }
    for (const file of binaryFiles) {
      deleteFileIfUnused(snapshot, file);
    }
    if (oldCoverFile) {
      deleteFileIfUnused(snapshot, oldCoverFile);
    }
    saveSnapshot(snapshot);
    res.json({ deleted: true });
  });

  // Inline PDF viewer stream (supports Range requests & ETag)
  app.get('/api/books/:id/pdf', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const book = snapshot.books.find((b) => b.id === req.params.id);
    if (!book) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    if (!canUserAccessBook(authUser, book, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const binaryId = book.binaryBookId || book.id;
    const pdfPath = getConfinedFilePath(`${binaryId}.pdf`);
    if (!pdfPath) {
      res.status(404).json({ error: 'PDF binary not uploaded' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.sendFile(pdfPath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'PDF binary not uploaded' });
      }
    });
  });

  // Download book (persists metadata in EPUB or serves native FB2/MOBI/PDF)
  app.get('/api/books/:id/download', requireAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const book = snapshot.books.find((b) => b.id === req.params.id);
    if (!book) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    if (!canUserAccessBook(authUser, book, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const binaryId = book.binaryBookId || book.id;
    const safeFileTitle = book.title.replace(/[^a-zA-Z0-9._-\s]/g, '').trim() || book.id;

    if (book.format === 'PDF') {
      const pdfBuf = readUploadedFile(`${binaryId}.pdf`);
      if (pdfBuf) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeFileTitle}.pdf"`);
        res.send(pdfBuf);
        return;
      }
    }

    if ((book.format === 'FB2' || book.format === 'MOBI') && book.storedFileExt && req.query.as !== 'epub') {
      const nativeBuf = readUploadedFile(`${binaryId}.${book.storedFileExt}`);
      if (nativeBuf) {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${safeFileTitle}.${book.storedFileExt}"`);
        res.send(nativeBuf);
        return;
      }
    }

    const existingEpub =
      book.format === 'EPUB' && book.hasUploadedBinary
        ? readUploadedFile(`${binaryId}.epub`) || undefined
        : undefined;
    const coverBuffer = resolveBookCoverBuffer(book);
    const epubBuffer = await buildEpubBuffer(book, coverBuffer, existingEpub);

    res.setHeader('Content-Type', 'application/epub+zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileTitle}.epub"`);
    res.send(epubBuffer);
  });

  function isSafePublicCoverUrl(rawUrl: string): URL | null {
    let parsed: URL;
    try {
      parsed = new URL(String(rawUrl));
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost') ||
      host === '::1' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      /^0\./.test(host) ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  }

  async function fetchCoverAsDataUri(imageUrl: string, timeoutMs = 3500): Promise<string | undefined> {
    const safeUrl = isSafePublicCoverUrl(imageUrl);
    if (!safeUrl) return undefined;
    try {
      const resp = await fetch(safeUrl.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!resp.ok) return undefined;
      const contentType = resp.headers.get('content-type') || 'image/jpeg';
      if (!contentType.toLowerCase().startsWith('image/')) return undefined;
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 250 || buf.length > 5 * 1024 * 1024) return undefined;
      return `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`;
    } catch {
      return undefined;
    }
  }

  app.get('/api/metadata/search', requireAuth, async (req, res) => {
    const rawQ = String(req.query.q || '').trim();
    if (!rawQ) {
      res.json({ results: [], offline: false });
      return;
    }

    const cleanQ = cleanSingleLineMetadata(rawQ).replace(/[_\-:]+/g, ' ').trim();
    const hasCyrillic = /[\u0400-\u04FF]/.test(cleanQ);

    type SearchCandidate = InternetMetadataResult & { thumbUrl?: string };
    type ProviderResult = { ok: boolean; items: SearchCandidate[] };

    const extractTagText = (block: string, tag: string): string => {
      const escaped = tag.replace(':', '\\:');
      const m = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i'));
      return m ? decodeEntities(m[1]).trim() : '';
    };

    // 1. Google Books Atom Feed (reliable without API key quota issues)
    const fetchGoogleBooksFeed = async (queryTerm: string): Promise<ProviderResult> => {
      try {
        const url = `https://books.google.com/books/feeds/volumes?q=${encodeURIComponent(
          queryTerm
        )}&max-results=8`;
        const resp = await fetch(url, {
          headers: { 'User-Agent': 'WebBooks/1.0' },
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) return { ok: false, items: [] };
        const xml = await resp.text();
        const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
        const items: SearchCandidate[] = [];

        for (const entry of entries) {
          const idRaw = extractTagText(entry, 'id');
          const volId = idRaw.split('/').pop() || String(items.length);
          const title = cleanSingleLineMetadata(
            extractTagText(entry, 'dc:title') || extractTagText(entry, 'title')
          );
          if (!title) continue;

          const author = cleanSingleLineMetadata(extractTagText(entry, 'dc:creator')) || 'Unknown Author';
          const publisher = cleanSingleLineMetadata(extractTagText(entry, 'dc:publisher')) || undefined;
          const description = cleanMetadataDescription(extractTagText(entry, 'dc:description')) || undefined;
          const dateRaw = extractTagText(entry, 'dc:date');
          const yearMatch = dateRaw.match(/\d{4}/);
          const language = cleanSingleLineMetadata(extractTagText(entry, 'dc:language')).slice(0, 2) || undefined;
          const isbnMatch = entry.match(/<dc:identifier>ISBN:([^<]+)<\/dc:identifier>/i);
          const subjectMatches = [...entry.matchAll(/<dc:subject>([^<]+)<\/dc:subject>/gi)]
            .map((m) => cleanSingleLineMetadata(decodeEntities(m[1])))
            .filter(Boolean)
            .slice(0, 4);

          const thumbMatch = entry.match(
            /<link[^>]*rel=['"]http:\/\/schemas\.google\.com\/books\/2008\/thumbnail['"][^>]*href=['"]([^'"]+)['"]/i
          );
          let coverUrl: string | undefined;
          let thumbUrl: string | undefined;
          if (thumbMatch) {
            const decodedHref = decodeEntities(thumbMatch[1]).replace(/^http:\/\//i, 'https:\/\/');
            thumbUrl = decodedHref.replace('&edge=curl', '');
            coverUrl = thumbUrl.replace(/zoom=\d+/, 'zoom=1');
          }

          items.push({
            key: `gbf:${volId}`,
            title,
            author,
            publishedYear: yearMatch ? yearMatch[0] : undefined,
            publisher,
            isbn: isbnMatch ? isbnMatch[1].trim() : undefined,
            language: language || (hasCyrillic ? 'ru' : 'en'),
            description,
            coverUrl,
            thumbUrl: thumbUrl || coverUrl,
            subjects: subjectMatches.length > 0 ? subjectMatches : undefined,
            source: 'Google Books',
          });
        }
        return { ok: true, items };
      } catch {
        return { ok: false, items: [] };
      }
    };

    // 2a. Yandex Images Cover Search (fast Russian + international covers)
    const fetchYandexCoverImages = async (queryTerm: string): Promise<ProviderResult> => {
      try {
        const coverQuery = `${queryTerm} ${hasCyrillic ? 'обложка книги' : 'book cover'}`;
        const url = `https://yandex.ru/images/search?text=${encodeURIComponent(coverQuery)}`;
        const resp = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': hasCyrillic ? 'ru-RU,ru;q=0.9,en;q=0.8' : 'en-US,en;q=0.9,ru;q=0.7',
          },
          signal: AbortSignal.timeout(5500),
        });
        if (!resp.ok) return { ok: false, items: [] };
        const rawHtml = await resp.text();
        if (/SmartCaptcha|вы не робот/i.test(rawHtml) && !rawHtml.includes('avatars.mds.yandex.net')) {
          return { ok: false, items: [] };
        }
        const decoded = rawHtml.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
        const items: SearchCandidate[] = [];
        const seen = new Set<string>();

        const pairRx =
          /"image":"(\/\/avatars\.mds\.yandex\.net\/[^"]+)"[^}]*?"url":"\/images\/search\?[^"]*?img_url=([^"&]+)[^"]*"(?:[^}]*?"alt":"([^"]*)")?/g;
        let m: RegExpExecArray | null;
        while ((m = pairRx.exec(decoded)) !== null && items.length < 14) {
          try {
            const thumbRaw = `https:${m[1]}`;
            const fullRaw = decodeURIComponent(m[2]).trim();
            const fullUrl = fullRaw.startsWith('//') ? `https:${fullRaw}` : fullRaw;
            if (!fullUrl || !isSafePublicCoverUrl(fullUrl) || /\.svg(\?|$)/i.test(fullUrl)) continue;
            if (seen.has(fullUrl)) continue;
            seen.add(fullUrl);
            const altTitle = m[3] ? cleanSingleLineMetadata(m[3]) : '';
            items.push({
              key: `yandex:${items.length}:${Buffer.from(fullUrl).toString('base64url').slice(0, 14)}`,
              title: altTitle || queryTerm,
              author: '',
              coverUrl: fullUrl,
              thumbUrl: isSafePublicCoverUrl(thumbRaw) ? thumbRaw : fullUrl,
              source: 'Yandex Images',
              coverOnly: true,
            });
          } catch {
            // Skip malformed Yandex item
          }
        }

        // Fallback: collect avatars.mds.yandex.net thumbnails directly if img_url pairing changed
        if (items.length === 0) {
          const thumbOnlyRx = /"(\/\/avatars\.mds\.yandex\.net\/i\?id=[^"&]+(?:&n=\d+)?)"/g;
          while ((m = thumbOnlyRx.exec(decoded)) !== null && items.length < 12) {
            const thumbUrl = `https:${m[1]}`;
            if (!isSafePublicCoverUrl(thumbUrl) || seen.has(thumbUrl)) continue;
            seen.add(thumbUrl);
            items.push({
              key: `yandex-t:${items.length}:${Buffer.from(thumbUrl).toString('base64url').slice(0, 14)}`,
              title: queryTerm,
              author: '',
              coverUrl: thumbUrl,
              thumbUrl,
              source: 'Yandex Images',
              coverOnly: true,
            });
          }
        }

        return { ok: true, items };
      } catch {
        return { ok: false, items: [] };
      }
    };

    // 2b. Web Cover Image Search (Bing Images — fast alternative book covers in all languages)
    const fetchWebCoverImages = async (queryTerm: string): Promise<ProviderResult> => {
      try {
        const coverQuery = `${queryTerm} ${hasCyrillic ? 'обложка книги' : 'book cover'}`;
        const url = `https://www.bing.com/images/search?q=${encodeURIComponent(
          coverQuery
        )}&form=HDRSC2`;
        const resp = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': hasCyrillic ? 'ru-RU,ru;q=0.9,en;q=0.8' : 'en-US,en;q=0.9',
          },
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) return { ok: false, items: [] };
        const html = await resp.text();
        const items: SearchCandidate[] = [];
        const seen = new Set<string>();

        const matches = [...html.matchAll(/class="iusc"[^>]*\sm="([^"]+)"/g)];
        for (const match of matches) {
          if (items.length >= 12) break;
          try {
            const payload = JSON.parse(decodeEntities(match[1])) as {
              murl?: string;
              turl?: string;
              t?: string;
            };
            const murl = payload.murl?.trim();
            if (!murl || !isSafePublicCoverUrl(murl)) continue;
            if (/\.svg(\?|$)/i.test(murl)) continue;
            if (seen.has(murl)) continue;
            seen.add(murl);

            const turl = payload.turl?.trim();
            items.push({
              key: `webcover:${items.length}:${Buffer.from(murl).toString('base64url').slice(0, 14)}`,
              title: cleanSingleLineMetadata(payload.t) || queryTerm,
              author: '',
              coverUrl: murl,
              thumbUrl: turl && isSafePublicCoverUrl(turl) ? turl : murl,
              source: 'Cover Search',
              coverOnly: true,
            });
          } catch {
            // Skip malformed image metadata attribute
          }
        }
        return { ok: true, items };
      } catch {
        return { ok: false, items: [] };
      }
    };

    // 3. Wikipedia Summary API (rich synopses & covers across languages)
    const fetchWikipedia = async (
      queryTerm: string,
      lang: 'ru' | 'en' | 'es'
    ): Promise<ProviderResult> => {
      try {
        const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
          queryTerm
        )}&limit=3&format=json`;
        const resp = await fetch(searchUrl, {
          headers: { 'User-Agent': 'WebBooks/1.0 (Wikipedia Books Client)' },
          signal: AbortSignal.timeout(4500),
        });
        if (!resp.ok) return { ok: false, items: [] };
        const data = (await resp.json()) as [string, string[], string[], string[]];
        const titles = (data[1] || []).slice(0, 2);

        const summaries = await Promise.all(
          titles.map(async (title): Promise<SearchCandidate | null> => {
            try {
              const sumUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
                title
              )}`;
              const sumResp = await fetch(sumUrl, {
                headers: { 'User-Agent': 'WebBooks/1.0 (Wikipedia Books Client)' },
                signal: AbortSignal.timeout(3500),
              });
              if (!sumResp.ok) return null;
              const s = (await sumResp.json()) as {
                title?: string;
                description?: string;
                extract?: string;
                thumbnail?: { source: string };
                originalimage?: { source: string };
              };
              if (!s.title) return null;

              let extractedAuthor = '';
              if (s.description) {
                const byMatch = s.description.match(
                  /(?:роман|повесть|книга|произведение|рассказ|автор|писатель)\s+([А-ЯЁ][а-яё]+(?:\s+[А-ЯЁ][а-яё]+){1,2})/i
                );
                if (byMatch) extractedAuthor = byMatch[1];
                const enMatch = s.description.match(
                  /(?:novel|book|play|story)\s+by\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})/i
                );
                if (enMatch) extractedAuthor = enMatch[1];
              }

              const coverUrl =
                s.originalimage?.source ||
                (s.thumbnail?.source ? s.thumbnail.source.replace(/\/\d+px-/, '/800px-') : undefined);
              return {
                key: `wiki:${lang}:${s.title}`,
                title: cleanSingleLineMetadata(s.title) || queryTerm,
                author:
                  cleanSingleLineMetadata(extractedAuthor) ||
                  (s.description ? cleanSingleLineMetadata(s.description) : 'Unknown Author'),
                description: cleanMetadataDescription(s.extract) || cleanMetadataDescription(s.description),
                language: lang,
                coverUrl,
                thumbUrl: s.thumbnail?.source || coverUrl,
                source: `Wikipedia (${lang.toUpperCase()})`,
              };
            } catch {
              return null;
            }
          })
        );

        return { ok: true, items: summaries.filter((x): x is SearchCandidate => Boolean(x)) };
      } catch {
        return { ok: false, items: [] };
      }
    };

    // 4. Open Library Works + Top 2 Editions (parallel, fast)
    const fetchOpenLibrary = async (queryTerm: string): Promise<ProviderResult> => {
      try {
        const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(
          queryTerm
        )}&limit=8&fields=key,title,author_name,first_publish_year,publisher,isbn,language,cover_i,subject`;
        const response = await fetch(url, {
          headers: { 'User-Agent': 'WebBooks/1.0 (Library Manager)' },
          signal: AbortSignal.timeout(5500),
        });
        if (!response.ok) return { ok: false, items: [] };
        const data = (await response.json()) as {
          docs?: Array<{
            key: string;
            title?: string;
            author_name?: string[];
            first_publish_year?: number;
            publisher?: string[];
            isbn?: string[];
            language?: string[];
            cover_i?: number;
            subject?: string[];
          }>;
        };

        const docs = data.docs || [];
        const results: SearchCandidate[] = docs.map((doc) => {
          const mainTitle = cleanSingleLineMetadata(doc.title) || queryTerm;
          const mainAuthor = cleanSingleLineMetadata(doc.author_name?.[0]) || 'Unknown Author';
          const mainLang = doc.language?.[0]?.slice(0, 2) || (hasCyrillic ? 'ru' : 'en');
          return {
            key: `ol:${doc.key}`,
            title: mainTitle,
            author: mainAuthor,
            publishedYear: doc.first_publish_year ? String(doc.first_publish_year) : undefined,
            publisher: cleanSingleLineMetadata(doc.publisher?.[0]) || undefined,
            isbn: doc.isbn?.[0],
            language: mainLang,
            coverUrl: doc.cover_i
              ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg?default=false`
              : undefined,
            thumbUrl: doc.cover_i
              ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg?default=false`
              : undefined,
            subjects: doc.subject?.slice(0, 4).map((s) => cleanSingleLineMetadata(s)).filter(Boolean),
            source: 'Open Library',
          };
        });

        // Fetch edition covers in parallel for the top 2 works only (bounded latency)
        const editionLists = await Promise.all(
          docs.slice(0, 2).map(async (doc) => {
            if (!doc.key) return [] as SearchCandidate[];
            try {
              const edResp = await fetch(`https://openlibrary.org${doc.key}/editions.json?limit=5`, {
                headers: { 'User-Agent': 'WebBooks/1.0' },
                signal: AbortSignal.timeout(2500),
              });
              if (!edResp.ok) return [];
              const edData = (await edResp.json()) as {
                entries?: Array<{
                  title?: string;
                  publish_date?: string;
                  publishers?: string[];
                  covers?: number[];
                }>;
              };
              const mainTitle = cleanSingleLineMetadata(doc.title) || queryTerm;
              const mainAuthor = cleanSingleLineMetadata(doc.author_name?.[0]) || 'Unknown Author';
              const mainLang = doc.language?.[0]?.slice(0, 2) || (hasCyrillic ? 'ru' : 'en');
              const edItems: SearchCandidate[] = [];
              for (const ed of edData.entries || []) {
                const edCoverId = ed.covers?.[0];
                if (edCoverId && edCoverId !== doc.cover_i) {
                  edItems.push({
                    key: `ol-ed:${edCoverId}`,
                    title: mainTitle,
                    editionTitle: ed.title ? cleanSingleLineMetadata(ed.title) : undefined,
                    author: mainAuthor,
                    publishedYear: ed.publish_date
                      ? cleanSingleLineMetadata(ed.publish_date).slice(-4)
                      : undefined,
                    publisher: cleanSingleLineMetadata(ed.publishers?.[0]),
                    language: mainLang,
                    coverUrl: `https://covers.openlibrary.org/b/id/${edCoverId}-L.jpg?default=false`,
                    thumbUrl: `https://covers.openlibrary.org/b/id/${edCoverId}-M.jpg?default=false`,
                    source: 'Open Library Edition',
                  });
                }
              }
              return edItems;
            } catch {
              return [];
            }
          })
        );

        return { ok: true, items: [...results, ...editionLists.flat()] };
      } catch {
        return { ok: false, items: [] };
      }
    };

    // 5. Apple Books (iTunes Search)
    const fetchAppleBooks = async (queryTerm: string, country: string): Promise<ProviderResult> => {
      try {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
          queryTerm
        )}&media=ebook&limit=6&country=${country}`;
        const response = await fetch(url, {
          headers: { 'User-Agent': 'WebBooks/1.0' },
          signal: AbortSignal.timeout(4500),
        });
        if (!response.ok) return { ok: false, items: [] };
        const data = (await response.json()) as {
          results?: Array<{
            trackId?: number;
            trackName?: string;
            artistName?: string;
            releaseDate?: string;
            description?: string;
            genres?: string[];
            artworkUrl100?: string;
          }>;
        };
        const items: SearchCandidate[] = (data.results || [])
          .filter((item) => item.trackName)
          .map((item) => ({
            key: `apple:${country}:${item.trackId || item.trackName}`,
            title: cleanSingleLineMetadata(item.trackName) || queryTerm,
            author: cleanSingleLineMetadata(item.artistName) || 'Unknown Author',
            publishedYear: item.releaseDate ? item.releaseDate.slice(0, 4) : undefined,
            description: cleanMetadataDescription(item.description) || undefined,
            coverUrl: item.artworkUrl100
              ? item.artworkUrl100.replace('100x100bb', '600x600bb')
              : undefined,
            thumbUrl: item.artworkUrl100 || undefined,
            subjects: item.genres
              ?.filter((g) => g.toLowerCase() !== 'books')
              .slice(0, 4)
              .map((s) => cleanSingleLineMetadata(s))
              .filter(Boolean),
            source: 'Apple Books',
          }));
        return { ok: true, items };
      } catch {
        return { ok: false, items: [] };
      }
    };

    try {
      const searchTasks: Promise<ProviderResult>[] = [
        fetchYandexCoverImages(cleanQ),
        fetchGoogleBooksFeed(cleanQ),
        fetchWebCoverImages(cleanQ),
        fetchOpenLibrary(cleanQ),
        fetchAppleBooks(cleanQ, hasCyrillic ? 'ru' : 'us'),
        fetchWikipedia(cleanQ, hasCyrillic ? 'ru' : 'en'),
      ];

      const settled = await Promise.allSettled(searchTasks);
      const anyProviderOnline = settled.some((s) => s.status === 'fulfilled' && s.value.ok);
      const combined = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value.items : []));

      const metaMerged: SearchCandidate[] = [];
      const yandexCovers: SearchCandidate[] = [];
      const otherCovers: SearchCandidate[] = [];
      const seenMetaSig = new Set<string>();
      const seenCoverUrl = new Set<string>();

      for (const item of combined) {
        if (item.coverOnly) {
          if (!item.coverUrl || seenCoverUrl.has(item.coverUrl)) continue;
          seenCoverUrl.add(item.coverUrl);
          if (item.source === 'Yandex Images') {
            yandexCovers.push(item);
          } else {
            otherCovers.push(item);
          }
          continue;
        }
        if (!item.title) continue;
        const normTitle = item.title.toLowerCase().trim();
        const normAuthor = item.author.toLowerCase().trim();
        const coverSig = item.coverUrl || 'no-cover';
        const signature = `${normTitle}|${normAuthor}|${coverSig}`;
        if (seenMetaSig.has(signature)) continue;
        seenMetaSig.add(signature);
        if (item.coverUrl) seenCoverUrl.add(item.coverUrl);
        metaMerged.push(item);
      }

      metaMerged.sort((a, b) => {
        const scoreA = (a.coverUrl ? 4 : 0) + (a.description ? 2 : 0) + (a.publishedYear ? 1 : 0);
        const scoreB = (b.coverUrl ? 4 : 0) + (b.description ? 2 : 0) + (b.publishedYear ? 1 : 0);
        return scoreB - scoreA;
      });

      const selected = [
        ...metaMerged.slice(0, 12),
        ...yandexCovers.slice(0, 12),
        ...otherCovers.slice(0, 10),
      ];

      const withThumbs = await Promise.all(
        selected.map(async ({ thumbUrl, ...item }) => {
          const previewSource = thumbUrl || item.coverUrl;
          if (!previewSource) return item;
          const previewDataUrl = await fetchCoverAsDataUri(previewSource, 2800);
          return {
            ...item,
            coverUrl: item.coverUrl,
            previewDataUrl: previewDataUrl || undefined,
          };
        })
      );

      res.json({ results: withThumbs, offline: !anyProviderOnline });
    } catch {
      res.json({ results: [], offline: true });
    }
  });

  app.post('/api/metadata/fetch-cover-data', requireAuth, async (req, res) => {
    const { url, fallbackBase64 } = req.body as { url?: string; fallbackBase64?: string };
    if (url) {
      const fetched = await fetchCoverAsDataUri(url, 8000);
      if (fetched) {
        res.json({ dataUrl: fetched });
        return;
      }
    }
    if (fallbackBase64 && fallbackBase64.startsWith('data:image/')) {
      res.json({ dataUrl: fallbackBase64 });
      return;
    }
    res.status(400).json({ error: 'Could not load remote cover for editing' });
  });

  app.post('/api/books/:id/import-cover-url', requireAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const index = snapshot.books.findIndex((b) => b.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    if (!canUserManageBook(authUser, snapshot.books[index], snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const { url, fallbackBase64 } = req.body as { url?: string; fallbackBase64?: string };
    const parsedUrl = url ? isSafePublicCoverUrl(url) : null;

    let buf: Buffer | null = null;
    if (parsedUrl) {
      try {
        const resp = await fetch(parsedUrl.toString(), {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(9000),
        });
        const contentType = resp.headers.get('content-type') || '';
        if (resp.ok && contentType.toLowerCase().startsWith('image/')) {
          const arrBuf = await resp.arrayBuffer();
          const candidate = Buffer.from(arrBuf);
          if (candidate.length > 250 && candidate.length <= 10 * 1024 * 1024) {
            buf = candidate;
          }
        }
      } catch {
        // Fall through to fallbackBase64 if supplied
      }
    }

    if (!buf && fallbackBase64) {
      const parsedFallback = parseCollectionCoverImage(fallbackBase64);
      if (parsedFallback) {
        buf = parsedFallback.buffer;
      }
    }

    if (!buf) {
      res.status(400).json({ error: 'Could not download remote cover' });
      return;
    }

    const oldCoverFile =
      snapshot.books[index].coverUrl?.startsWith('/api/files/')
        ? path.basename(snapshot.books[index].coverUrl)
        : null;
    const saved = saveUploadedFile(`${snapshot.books[index].id}-cover-${Date.now()}.jpg`, buf);
    snapshot.books[index].coverUrl = `/api/files/${saved}`;
    snapshot.books[index].updatedAt = new Date().toISOString();
    if (oldCoverFile && oldCoverFile !== saved) {
      deleteFileIfUnused(snapshot, oldCoverFile);
    }
    saveSnapshot(snapshot);
    res.json({ book: snapshot.books[index] });
  });

  app.post('/api/books/:id/extract-cover', requireAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const index = snapshot.books.findIndex((b) => b.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }
    const book = snapshot.books[index];
    if (!canUserManageBook(authUser, book, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const binaryId = book.binaryBookId || book.id;
    const candidates = Array.from(
      new Set(
        [
          book.storedFileExt ? `${binaryId}.${book.storedFileExt}` : '',
          `${binaryId}.epub`,
          `${binaryId}.fb2.zip`,
          `${binaryId}.fb2`,
          `${binaryId}.mobi`,
          `${binaryId}.prc`,
          `${binaryId}.azw`,
        ].filter(Boolean)
      )
    );

    let matchedFilename = '';
    let binaryBuf: Buffer | null = null;
    for (const candidate of candidates) {
      const read = readUploadedFile(candidate);
      if (read && read.length > 0) {
        matchedFilename = candidate;
        binaryBuf = read;
        break;
      }
    }

    if (!binaryBuf || !matchedFilename) {
      res.status(404).json({ error: 'Book file binary is not stored on server' });
      return;
    }

    try {
      let coverBuffer: Buffer | undefined;
      let coverExt: string | undefined;
      const lower = matchedFilename.toLowerCase();

      if (lower.endsWith('.epub')) {
        const parsed = await parseEpubBuffer(binaryBuf, matchedFilename);
        coverBuffer = parsed.coverBuffer;
        coverExt = parsed.coverExt;
      } else if (lower.endsWith('.fb2') || lower.endsWith('.fb2.zip')) {
        const parsed = await parseFb2Buffer(binaryBuf, matchedFilename);
        coverBuffer = parsed.coverBuffer;
        coverExt = parsed.coverExt;
      } else if (/\.(mobi|prc|azw)$/i.test(lower)) {
        const parsed = parseMobiBuffer(binaryBuf, matchedFilename);
        coverBuffer = parsed.coverBuffer;
        coverExt = parsed.coverExt;
      }

      if (!coverBuffer || coverBuffer.length < 64) {
        res.status(404).json({ error: 'No cover image found inside book file' });
        return;
      }

      let safeExt = coverExt === 'jpeg' ? 'jpg' : coverExt || 'jpg';
      if (
        coverBuffer.length >= 4 &&
        coverBuffer[0] === 0x89 &&
        coverBuffer[1] === 0x50 &&
        coverBuffer[2] === 0x4e &&
        coverBuffer[3] === 0x47
      ) {
        safeExt = 'png';
      } else if (
        coverBuffer.length >= 12 &&
        coverBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        coverBuffer.subarray(8, 12).toString('ascii') === 'WEBP'
      ) {
        safeExt = 'webp';
      } else if (coverBuffer.length >= 3 && coverBuffer.subarray(0, 3).toString('ascii') === 'GIF') {
        safeExt = 'gif';
      } else if (!['png', 'webp', 'gif', 'jpg'].includes(safeExt)) {
        safeExt = 'jpg';
      }

      const oldCoverFile =
        book.coverUrl?.startsWith('/api/files/') ? path.basename(book.coverUrl) : null;
      const saved = saveUploadedFile(`${book.id}-cover-${Date.now()}.${safeExt}`, coverBuffer);
      snapshot.books[index] = {
        ...book,
        coverUrl: `/api/files/${saved}`,
        updatedAt: new Date().toISOString(),
      };
      if (oldCoverFile && oldCoverFile !== saved) {
        deleteFileIfUnused(snapshot, oldCoverFile);
      }
      saveSnapshot(snapshot);
      res.json({ book: snapshot.books[index] });
    } catch {
      res.status(500).json({ error: 'Failed to extract cover from book file' });
    }
  });

  // =========================================================================
  // Reading Progress & Bookmarks
  // =========================================================================
  app.put('/api/progress', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const body = req.body as {
      bookId: string;
      profileId?: string;
      percentage: number;
      status?: ReadingStatus;
      currentChapterIndex?: number;
      chapterProgressFraction?: number;
      elapsedDeltaSeconds?: number;
      bookmarks?: ReadingProgress['bookmarks'];
    };

    if (!body.bookId) {
      res.status(400).json({ error: 'bookId is required' });
      return;
    }

    const snapshot = getSnapshot();
    const book = snapshot.books.find((b) => b.id === body.bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found' });
      return;
    }

    let profile = snapshot.profiles.find((p) => p.id === body.profileId);
    if (!profile) {
      profile =
        snapshot.profiles.find(
          (p) => p.id === authUser.profileId || p.ownerId === authUser.id
        ) || (authUser.role === 'admin' ? snapshot.profiles[0] : undefined);
    }
    if (!profile) {
      profile = {
        id: authUser.profileId || `profile-${authUser.id}`,
        name: authUser.displayName || authUser.username || 'Reader',
        avatarColor: authUser.role === 'admin' ? '#2563EB' : '#525252',
        createdAt: authUser.createdAt || new Date().toISOString(),
        dailyGoalMinutes: 30,
        ownerId: authUser.id,
      };
      snapshot.profiles.push(profile);
    }

    if (!canUserAccessBook(authUser, book, snapshot) || !canUserAccessProfile(authUser, profile)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const resolvedProfileId = profile.id;
    const pct = Math.max(0, Math.min(100, Math.round(body.percentage)));
    const now = new Date().toISOString();
    const idx = snapshot.progress.findIndex(
      (p) =>
        p.bookId === body.bookId &&
        (p.profileId === resolvedProfileId ||
          (body.profileId ? p.profileId === body.profileId : false) ||
          p.profileId === authUser.id)
    );

    const computedStatus: ReadingStatus =
      body.status || (pct >= 100 ? 'finished' : pct > 0 ? 'reading' : 'unread');

    const chapterFraction =
      typeof body.chapterProgressFraction === 'number' && !isNaN(body.chapterProgressFraction)
        ? Math.max(0, Math.min(1, body.chapterProgressFraction))
        : undefined;

    if (idx >= 0) {
      const prev = snapshot.progress[idx];
      snapshot.progress[idx] = {
        ...prev,
        profileId: resolvedProfileId,
        percentage: pct,
        status: computedStatus,
        currentChapterIndex: body.currentChapterIndex ?? prev.currentChapterIndex,
        chapterProgressFraction:
          chapterFraction !== undefined ? chapterFraction : prev.chapterProgressFraction,
        elapsedSeconds: prev.elapsedSeconds + (body.elapsedDeltaSeconds || 0),
        startedAt: prev.startedAt || (pct > 0 ? now : undefined),
        lastReadAt: now,
        finishedAt: computedStatus === 'finished' ? prev.finishedAt || now : undefined,
        bookmarks: body.bookmarks !== undefined ? body.bookmarks : prev.bookmarks,
      };
    } else {
      snapshot.progress.push({
        bookId: body.bookId,
        profileId: resolvedProfileId,
        percentage: pct,
        status: computedStatus,
        currentChapterIndex: body.currentChapterIndex || 0,
        chapterProgressFraction: chapterFraction,
        elapsedSeconds: body.elapsedDeltaSeconds || 0,
        startedAt: pct > 0 ? now : undefined,
        lastReadAt: now,
        finishedAt: computedStatus === 'finished' ? now : undefined,
        bookmarks: body.bookmarks || [],
      });
    }

    saveSnapshot(snapshot);
    res.json({
      progress: snapshot.progress.find(
        (p) => p.bookId === body.bookId && p.profileId === resolvedProfileId
      ),
    });
  });

  app.post('/api/progress/reset', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const { profileId } = req.body as { profileId?: string };
    const snapshot = getSnapshot();
    const targetProfile =
      snapshot.profiles.find((p) => p.id === profileId) ||
      snapshot.profiles.find(
        (p) => p.id === authUser.profileId || p.ownerId === authUser.id
      ) ||
      (authUser.role === 'admin' ? snapshot.profiles[0] : undefined);
    if (!targetProfile) {
      res.status(400).json({ error: 'Valid profileId is required' });
      return;
    }
    if (!canUserAccessProfile(authUser, targetProfile)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    snapshot.progress = snapshot.progress.filter(
      (p) => p.profileId !== targetProfile.id && p.profileId !== authUser.id
    );
    saveSnapshot(snapshot);
    res.json({ progress: sanitizePublicSnapshot(authUser).progress });
  });

  // =========================================================================
  // Profiles
  // =========================================================================
  app.post('/api/profiles', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const { name, avatarColor, dailyGoalMinutes } = req.body as Partial<Profile>;
    if (!name?.trim()) {
      res.status(400).json({ error: 'Profile name is required' });
      return;
    }
    const snapshot = getSnapshot();
    const profile: Profile = {
      id: `profile-${Date.now()}`,
      name: name.trim(),
      avatarColor: avatarColor || '#525252',
      createdAt: new Date().toISOString(),
      dailyGoalMinutes: dailyGoalMinutes || 30,
      ownerId: authUser.id,
    };
    snapshot.profiles.push(profile);
    saveSnapshot(snapshot);
    res.status(201).json({ profile });
  });

  app.patch('/api/profiles/:id', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const idx = snapshot.profiles.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const current = snapshot.profiles[idx];
    if (!canUserAccessProfile(authUser, current)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const updates = req.body as Partial<Profile>;
    snapshot.profiles[idx] = {
      ...current,
      name: updates.name !== undefined && updates.name.trim() ? updates.name.trim() : current.name,
      avatarColor: updates.avatarColor !== undefined ? String(updates.avatarColor) : current.avatarColor,
      dailyGoalMinutes:
        updates.dailyGoalMinutes !== undefined
          ? Math.max(5, Math.min(600, Number(updates.dailyGoalMinutes) || current.dailyGoalMinutes))
          : current.dailyGoalMinutes,
    };
    saveSnapshot(snapshot);
    res.json({
      profile: {
        id: snapshot.profiles[idx].id,
        name: snapshot.profiles[idx].name,
        avatarColor: snapshot.profiles[idx].avatarColor,
        createdAt: snapshot.profiles[idx].createdAt,
        dailyGoalMinutes: snapshot.profiles[idx].dailyGoalMinutes,
        ownerId: snapshot.profiles[idx].ownerId,
      },
    });
  });

  app.delete('/api/profiles/:id', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const target = snapshot.profiles.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    if (!canUserAccessProfile(authUser, target)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    if (target.id === authUser.profileId) {
      res.status(400).json({ error: 'Cannot delete primary account profile' });
      return;
    }
    const userVisibleProfiles = snapshot.profiles.filter((p) => canUserAccessProfile(authUser, p));
    if (userVisibleProfiles.length <= 1) {
      res.status(400).json({ error: 'Cannot delete the last remaining profile' });
      return;
    }
    snapshot.profiles = snapshot.profiles.filter((p) => p.id !== req.params.id);
    snapshot.progress = snapshot.progress.filter((p) => p.profileId !== req.params.id);
    saveSnapshot(snapshot);
    res.json({ deleted: true });
  });

  // =========================================================================
  // Collections
  // =========================================================================
  function parseCollectionCoverImage(dataUri: string): { buffer: Buffer; ext: string } | null {
    const match = /^data:image\/(png|jpeg|jpg|webp|gif)(?:;[^;,]+)*;base64,([\s\S]+)$/i.exec(dataUri.trim());
    if (!match) return null;
    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const cleanB64 = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.length === 0 || buffer.length > 12 * 1024 * 1024) return null;
    return { buffer, ext };
  }

  app.post('/api/collections', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const { name, description, coverBase64 } = req.body as Partial<Collection> & {
      coverBase64?: string;
    };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Collection name is required' });
      return;
    }
    const id = `col-${Date.now()}`;
    let coverUrl: string | undefined;
    if (coverBase64) {
      const parsedImg = parseCollectionCoverImage(coverBase64);
      if (!parsedImg) {
        res.status(400).json({ error: 'Invalid collection image format or size (max 8MB PNG/JPG/WEBP)' });
        return;
      }
      const savedName = saveUploadedFile(`${id}-cover-${Date.now()}.${parsedImg.ext}`, parsedImg.buffer);
      coverUrl = `/api/files/${savedName}`;
    }
    const snapshot = getSnapshot();
    const collection: Collection = {
      id,
      name: name.trim(),
      description: description?.trim() || '',
      coverUrl,
      createdAt: new Date().toISOString(),
      ownerId: authUser.id,
    };
    snapshot.collections.push(collection);
    saveSnapshot(snapshot);
    res.status(201).json({ collection });
  });

  app.patch('/api/collections/:id', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const idx = snapshot.collections.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Collection not found' });
      return;
    }
    const existing = snapshot.collections[idx];
    if (!canUserManageCollection(authUser, existing, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const { name, description, coverBase64, coverUrl } = req.body as Partial<Collection> & {
      coverBase64?: string;
    };

    let nextCoverUrl = existing.coverUrl;
    if (coverBase64) {
      const parsedImg = parseCollectionCoverImage(coverBase64);
      if (!parsedImg) {
        res.status(400).json({ error: 'Invalid collection image format or size (max 8MB PNG/JPG/WEBP)' });
        return;
      }
      if (existing.coverUrl?.startsWith('/api/files/')) {
        deleteUploadedFile(existing.coverUrl.replace('/api/files/', ''));
      }
      const savedName = saveUploadedFile(`${existing.id}-cover-${Date.now()}.${parsedImg.ext}`, parsedImg.buffer);
      nextCoverUrl = `/api/files/${savedName}`;
    } else if (coverUrl === '' || coverUrl === null) {
      if (existing.coverUrl?.startsWith('/api/files/')) {
        deleteUploadedFile(existing.coverUrl.replace('/api/files/', ''));
      }
      nextCoverUrl = undefined;
    }

    snapshot.collections[idx] = {
      ...existing,
      name: name?.trim() || existing.name,
      description: description !== undefined ? description.trim() : existing.description,
      coverUrl: nextCoverUrl,
    };
    saveSnapshot(snapshot);
    res.json({ collection: snapshot.collections[idx] });
  });

  app.delete('/api/collections/:id', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const snapshot = getSnapshot();
    const existing = snapshot.collections.find((c) => c.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Collection not found' });
      return;
    }
    if (!canUserManageCollection(authUser, existing, snapshot)) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const oldCoverFile = existing.coverUrl?.startsWith('/api/files/')
      ? existing.coverUrl.replace('/api/files/', '')
      : '';
    snapshot.collections = snapshot.collections.filter((c) => c.id !== req.params.id);
    snapshot.books = snapshot.books.map((b) => ({
      ...b,
      collectionIds: b.collectionIds.filter((cid) => cid !== req.params.id),
    }));
    if (snapshot.shareLinks) {
      snapshot.shareLinks = snapshot.shareLinks.filter(
        (s) => !(s.scope === 'collection' && s.collectionId === req.params.id)
      );
    }
    if (oldCoverFile) {
      deleteFileIfUnused(snapshot, oldCoverFile);
    }
    saveSnapshot(snapshot);
    res.json({ deleted: true });
  });

  // =========================================================================
  // Custom Fonts Management
  // =========================================================================
  app.post('/api/fonts', requireAuth, (req, res) => {
    const { name, filename, base64 } = req.body as { name?: string; filename: string; base64: string };
    if (!filename || !base64) {
      res.status(400).json({ error: 'Font file is required' });
      return;
    }
    const extMatch = filename.toLowerCase().match(/\.(ttf|otf|woff|woff2)$/);
    if (!extMatch) {
      res.status(400).json({ error: 'Supported font formats: .ttf, .otf, .woff, .woff2' });
      return;
    }
    const format = extMatch[1] as FontAsset['format'];
    const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    const id = `font-${Date.now()}`;
    const storedName = saveUploadedFile(`${id}.${format}`, buffer);
    const displayName = name?.trim() || filename.replace(/\.(ttf|otf|woff|woff2)$/i, '');

    const font: FontAsset = {
      id,
      name: displayName,
      family: `Books_${id}`,
      format,
      fileSizeBytes: buffer.length,
      cssUrl: `/api/files/${storedName}`,
      downloadUrl: `/api/fonts/${id}/download`,
      isBuiltin: false,
      addedAt: new Date().toISOString(),
    };

    const snapshot = getSnapshot();
    snapshot.fonts.push(font);
    saveSnapshot(snapshot);
    res.status(201).json({ font });
  });

  app.get('/api/fonts/:id/download', requireAuth, (req, res) => {
    const snapshot = getSnapshot();
    const font = snapshot.fonts.find((f) => f.id === req.params.id);
    if (!font) {
      res.status(404).json({ error: 'Font not found' });
      return;
    }
    if (font.isBuiltin) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${font.name.replace(/\s+/g, '_')}.txt"`);
      res.send(`Books Built-in Reading Typeface: ${font.name}\nCSS Family: ${font.family}`);
      return;
    }
    const buf = readUploadedFile(`${font.id}.${font.format}`);
    if (!buf) {
      res.status(404).json({ error: 'Font binary missing' });
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${font.name}.${font.format}"`);
    res.send(buf);
  });

  app.delete('/api/fonts/:id', requireAuth, (req, res) => {
    const snapshot = getSnapshot();
    const font = snapshot.fonts.find((f) => f.id === req.params.id);
    if (!font) {
      res.status(404).json({ error: 'Font not found' });
      return;
    }
    if (font.isBuiltin) {
      res.status(400).json({ error: 'Built-in fonts cannot be removed' });
      return;
    }
    deleteUploadedFile(`${font.id}.${font.format}`);
    snapshot.fonts = snapshot.fonts.filter((f) => f.id !== req.params.id);
    saveSnapshot(snapshot);
    res.json({ deleted: true });
  });

  // =========================================================================
  // Full Backup Export / Restore & Library Maintenance (Admin only)
  // =========================================================================
  app.get('/api/backup/export', requireAuth, requireAdminMiddleware, async (_req, res) => {
    try {
      const snapshot = getSnapshot();
      const storedFiles = listStoredFiles();
      const zip = new JSZip();

      zip.file('books-db.json', JSON.stringify(snapshot, null, 2));
      zip.file(
        'backup-manifest.json',
        JSON.stringify(
          {
            app: 'Books',
            formatVersion: 1,
            exportedAt: new Date().toISOString(),
            counts: {
              books: snapshot.books.length,
              users: snapshot.users?.length || 0,
              profiles: snapshot.profiles.length,
              collections: snapshot.collections.length,
              files: storedFiles.length,
            },
          },
          null,
          2
        )
      );

      const filesFolder = zip.folder('files');
      for (const fileName of storedFiles) {
        const buf = readUploadedFile(fileName);
        if (buf && filesFolder) {
          filesFolder.file(fileName, buf);
        }
      }

      const archiveBuf = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="books-full-backup-${stamp}.zip"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(archiveBuf);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Backup export failed' });
    }
  });

  app.post(
    '/api/backup/restore',
    requireAuth,
    requireAdminMiddleware,
    express.raw({
      type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      limit: '512mb',
    }),
    async (req, res) => {
      try {
        const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'Uploaded ZIP archive is empty or invalid content type' });
          return;
        }

        const zip = await JSZip.loadAsync(req.body);
        const dbEntry = zip.file('books-db.json');
        if (!dbEntry) {
          res.status(400).json({ error: 'Invalid backup archive: books-db.json not found' });
          return;
        }

        let parsed: LibrarySnapshot;
        try {
          parsed = JSON.parse(await dbEntry.async('text')) as LibrarySnapshot;
        } catch {
          res.status(400).json({ error: 'Invalid backup archive: books-db.json is corrupted' });
          return;
        }

        if (
          !parsed ||
          !Array.isArray(parsed.books) ||
          !Array.isArray(parsed.profiles) ||
          !Array.isArray(parsed.collections) ||
          !Array.isArray(parsed.progress) ||
          !Array.isArray(parsed.fonts)
        ) {
          res.status(400).json({ error: 'Invalid backup archive schema in books-db.json' });
          return;
        }

        const filesToRestore: Array<{ name: string; buffer: Buffer }> = [];
        for (const [entryPath, entry] of Object.entries(zip.files)) {
          if (entry.dir) continue;
          const match = /^files\/([^/\\]+)$/.exec(entryPath);
          if (!match) continue;
          const fileName = match[1];
          if (!fileName || fileName === '.' || fileName === '..' || fileName.includes('..')) {
            continue;
          }
          const buffer = await entry.async('nodebuffer');
          filesToRestore.push({ name: fileName, buffer });
        }

        const { filesRestored } = restoreFullBackup(parsed, filesToRestore);
        const currentSnapshot = getSnapshot();
        const activeUserInRestored =
          currentSnapshot.users?.find((u) => u.id === authUser.id) ||
          currentSnapshot.users?.find((u) => u.role === 'admin') ||
          authUser;

        res.json({
          ok: true,
          counts: {
            books: currentSnapshot.books.length,
            users: currentSnapshot.users?.length || 0,
            collections: currentSnapshot.collections.length,
            files: filesRestored,
          },
          snapshot: sanitizePublicSnapshot(activeUserInRestored),
        });
      } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : 'Backup restore failed' });
      }
    }
  );

  // =========================================================================
  // Share Links (Any authenticated user can share Book, Series, Collection, Author)
  // =========================================================================
  app.post('/api/shares', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const { scope, value } = req.body as { scope?: ShareScope; value?: string };
    const cleanValue = typeof value === 'string' ? value.trim() : '';

    if (!scope || !['book', 'series', 'collection', 'author'].includes(scope) || !cleanValue) {
      res.status(400).json({ error: 'Valid share scope and target value are required' });
      return;
    }

    const snapshot = getSnapshot();
    const accessibleBooks = snapshot.books.filter((b) => canUserAccessBook(authUser, b, snapshot));

    if (scope === 'book') {
      const targetBook = accessibleBooks.find((b) => b.id === cleanValue);
      if (!targetBook) {
        res.status(404).json({ error: 'Book not found or not accessible' });
        return;
      }
    } else if (scope === 'collection') {
      const targetCol = snapshot.collections.find((c) => c.id === cleanValue);
      if (!targetCol || !canUserAccessCollection(authUser, targetCol, snapshot)) {
        res.status(404).json({ error: 'Collection not found or not accessible' });
        return;
      }
    } else if (scope === 'series') {
      const hasSeries = accessibleBooks.some((b) => b.series === cleanValue);
      if (!hasSeries) {
        res.status(404).json({ error: 'Series not found in your library' });
        return;
      }
    } else if (scope === 'author') {
      const hasAuthor = accessibleBooks.some((b) => b.author === cleanValue);
      if (!hasAuthor) {
        res.status(404).json({ error: 'Author not found in your library' });
        return;
      }
    }

    if (!snapshot.shareLinks) {
      snapshot.shareLinks = [];
    }

    const existing = snapshot.shareLinks.find((s) => {
      if (s.createdByUserId !== authUser.id || s.scope !== scope) return false;
      if (scope === 'book') return s.bookId === cleanValue;
      if (scope === 'collection') return s.collectionId === cleanValue;
      if (scope === 'series') return s.seriesName === cleanValue;
      return s.authorName === cleanValue;
    });

    if (existing) {
      res.json({
        shareLink: existing,
        sharePath: `/?share=${encodeURIComponent(existing.token)}`,
      });
      return;
    }

    const token = crypto.randomBytes(12).toString('base64url');
    const created: ShareLink = {
      token,
      scope,
      createdByUserId: authUser.id,
      createdAt: new Date().toISOString(),
      ...(scope === 'book' ? { bookId: cleanValue } : {}),
      ...(scope === 'series' ? { seriesName: cleanValue } : {}),
      ...(scope === 'collection' ? { collectionId: cleanValue } : {}),
      ...(scope === 'author' ? { authorName: cleanValue } : {}),
    };

    snapshot.shareLinks.push(created);
    saveSnapshot(snapshot);
    res.status(201).json({
      shareLink: created,
      sharePath: `/?share=${encodeURIComponent(token)}`,
    });
  });

  app.post('/api/shares/:token/claim', requireAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const rawToken = String(req.params.token || '').trim();
    const snapshot = getSnapshot();
    const link = (snapshot.shareLinks || []).find((s) => s.token === rawToken);

    if (!link) {
      res.status(404).json({ error: 'Share link is invalid or expired' });
      return;
    }

    const creatorUser = snapshot.users?.find((u) => u.id === link.createdByUserId);
    const isVisibleToCreator = (b: Book): boolean => {
      if (creatorUser) return canUserAccessBook(creatorUser, b, snapshot);
      return !b.hiddenByUserIds?.includes(link.createdByUserId);
    };

    let sourceBooks: Book[] = [];
    let label = '';
    let sourceCollection: Collection | undefined;

    if (link.scope === 'book' && link.bookId) {
      const b = snapshot.books.find((item) => item.id === link.bookId);
      if (b && isVisibleToCreator(b)) {
        sourceBooks = [b];
        label = b.title;
      }
    } else if (link.scope === 'series' && link.seriesName) {
      sourceBooks = snapshot.books
        .filter((b) => b.series === link.seriesName && isVisibleToCreator(b))
        .sort((a, b) => (a.seriesIndex || 0) - (b.seriesIndex || 0));
      label = link.seriesName;
    } else if (link.scope === 'author' && link.authorName) {
      sourceBooks = snapshot.books.filter(
        (b) => b.author === link.authorName && isVisibleToCreator(b)
      );
      label = link.authorName;
    } else if (link.scope === 'collection' && link.collectionId) {
      sourceCollection = snapshot.collections.find((c) => c.id === link.collectionId);
      if (sourceCollection) {
        label = sourceCollection.name;
        sourceBooks = snapshot.books.filter(
          (b) => b.collectionIds.includes(sourceCollection!.id) && isVisibleToCreator(b)
        );
      }
    }

    if (sourceBooks.length === 0 && !(link.scope === 'collection' && sourceCollection)) {
      res.status(404).json({ error: 'Shared items are no longer available' });
      return;
    }

    const recipientVisibleBooks = snapshot.books.filter((b) =>
      canUserAccessBook(authUser, b, snapshot)
    );

    const hasBookAlready = (src: Book): boolean => {
      const srcCanonicalId = src.sourceBookId || src.id;
      const srcTitle = src.title.trim().toLowerCase();
      return recipientVisibleBooks.some((rb) => {
        if (rb.id === src.id || rb.id === srcCanonicalId) return true;
        if (rb.sourceBookId && rb.sourceBookId === srcCanonicalId) return true;
        if (
          src.documentHash &&
          rb.documentHash === src.documentHash &&
          rb.title.trim().toLowerCase() === srcTitle
        ) {
          return true;
        }
        return false;
      });
    };

    const booksToAdd = sourceBooks.filter((src) => !hasBookAlready(src));
    const skippedCount = sourceBooks.length - booksToAdd.length;
    const now = new Date().toISOString();

    let targetCollectionId: string | undefined;
    if (link.scope === 'collection' && sourceCollection && booksToAdd.length > 0) {
      const accessibleExistingCol = snapshot.collections.find(
        (c) =>
          canUserAccessCollection(authUser, c, snapshot) &&
          (c.id === sourceCollection!.id ||
            (c.ownerId === authUser.id &&
              c.name.trim().toLowerCase() === sourceCollection!.name.trim().toLowerCase()))
      );
      if (accessibleExistingCol) {
        targetCollectionId = accessibleExistingCol.id;
      } else {
        const newCol: Collection = {
          id: `col-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          name: sourceCollection.name,
          description: sourceCollection.description,
          coverUrl: sourceCollection.coverUrl,
          createdAt: now,
          ownerId: authUser.id,
        };
        snapshot.collections.push(newCol);
        targetCollectionId = newCol.id;
      }
    }

    const addedTitles: string[] = [];
    const newClones: Book[] = booksToAdd.map((src) => {
      addedTitles.push(src.title);
      return {
        ...src,
        id: `book-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        binaryBookId: src.binaryBookId || src.id,
        sourceBookId: src.sourceBookId || src.id,
        ownerId: authUser.id,
        hiddenByUserIds: undefined,
        collectionIds: targetCollectionId ? [targetCollectionId] : [],
        chapters: src.chapters.map((ch) => ({ ...ch })),
        tags: [...src.tags],
        addedAt: now,
        updatedAt: now,
      };
    });

    if (newClones.length > 0) {
      snapshot.books = [...newClones, ...snapshot.books];
      saveSnapshot(snapshot);
    }

    res.json({
      scope: link.scope,
      label: label || link.scope,
      addedCount: newClones.length,
      skippedCount,
      addedTitles,
      snapshot: sanitizePublicSnapshot(authUser),
    });
  });

  app.post('/api/library/wipe', requireAuth, requireAdminMiddleware, (req, res) => {
    const authUser = (req as express.Request & { authUser?: UserAccount }).authUser!;
    const { confirm } = (req.body || {}) as { confirm?: string };
    if (confirm !== 'WIPE_ALL') {
      res.status(400).json({ error: 'Explicit wipe confirmation required' });
      return;
    }
    wipeAllData();
    res.json(sanitizePublicSnapshot(authUser));
  });

  app.put('/api/settings/app-name', requireAuth, requireAdminMiddleware, (req, res) => {
    const raw = (req.body as { appName?: unknown } | undefined)?.appName;
    const clean =
      typeof raw === 'string'
        ? raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48)
        : '';
    const snapshot = getSnapshot();
    if (!clean || clean === 'WebBooks') {
      delete snapshot.appName;
    } else {
      snapshot.appName = clean;
    }
    saveSnapshot(snapshot);
    res.json({ appName: snapshot.appName || 'WebBooks' });
  });

  app.get('/manifest.webmanifest', (_req, res) => {
    const snapshot = getSnapshot();
    const effectiveName = snapshot.appName || 'WebBooks';
    const manifestPath = path.resolve(process.cwd(), 'public', 'manifest.webmanifest');
    let manifest: Record<string, unknown> = {
      id: '/',
      name: effectiveName,
      short_name: effectiveName,
      description: 'Self-hosted offline e-book library and reader.',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#171717',
      background_color: '#121212',
    };
    try {
      if (fs.existsSync(manifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<string, unknown>;
        manifest = { ...parsed, name: effectiveName, short_name: effectiveName };
      }
    } catch {
      // keep fallback manifest
    }
    res.type('application/manifest+json').send(JSON.stringify(manifest, null, 2));
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src/assets')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const storage = getStoragePaths();
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`WebBooks Server running on http://0.0.0.0:${PORT} (storage: ${storage.rootDir})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WebBooks Server:', err);
  process.exit(1);
});
