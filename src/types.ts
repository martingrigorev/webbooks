export type BookFormat = 'EPUB' | 'FB2' | 'MOBI' | 'PDF';

export type AppTheme =
  | 'auto'
  | 'light'
  | 'coffee'
  | 'sage'
  | 'apple'
  | 'dark'
  | 'monokai'
  | 'dracula'
  | 'nord'
  | 'midnight';

export type DesktopGridCols = 'default' | 3 | 4 | 5 | 6 | 7 | 8;
export type ContinueDesktopGridCols = 'default' | 2 | 3 | 4 | 5 | 6;
export type MobileGridCols = 'default' | 1 | 2 | 3;

export interface GridPrefs {
  desktopCols: DesktopGridCols;
  mobileCols: MobileGridCols;
  continueDesktopCols: ContinueDesktopGridCols;
  continueMobileCols: MobileGridCols;
}

export type ReadingStatus = 'unread' | 'reading' | 'finished';

export type UserRole = 'admin' | 'user';

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  mustChangePassword: boolean;
  profileId: string;
  sharesAdminLibrary?: boolean;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  mustChangePassword: boolean;
  profileId: string;
  sharesAdminLibrary?: boolean;
  createdAt: string;
}

export interface AuthStatusResponse {
  adminConfigured: boolean;
  envAdminOverride: boolean;
  userCount: number;
  appName?: string;
}

export interface BookChapter {
  id: string;
  title: string;
  content: string;
}

export interface Book {
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  description: string;
  coverUrl: string;
  coverAccent?: string;
  format: BookFormat;
  fileSizeBytes: number;
  language: string;
  publisher?: string;
  publishedYear?: string;
  isbn?: string;
  series?: string;
  seriesIndex?: number;
  tags: string[];
  collectionIds: string[];
  chapters: BookChapter[];
  chaptersLoaded?: boolean;
  wordCount: number;
  pageCount: number;
  addedAt: string;
  updatedAt: string;
  documentHash: string;
  hasUploadedBinary?: boolean;
  storedFileExt?: string;
  binaryBookId?: string;
  sourceBookId?: string;
  ownerId?: string;
  hiddenByUserIds?: string[];
}

export interface Bookmark {
  id: string;
  chapterIndex: number;
  chapterTitle: string;
  percentage: number;
  note?: string;
  createdAt: string;
}

export interface ReadingProgress {
  bookId: string;
  profileId: string;
  percentage: number;
  status: ReadingStatus;
  currentChapterIndex: number;
  chapterProgressFraction?: number;
  elapsedSeconds: number;
  startedAt?: string;
  lastReadAt?: string;
  finishedAt?: string;
  bookmarks: Bookmark[];
}

export interface Profile {
  id: string;
  name: string;
  avatarColor: string;
  createdAt: string;
  dailyGoalMinutes: number;
  ownerId?: string;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  coverUrl?: string;
  createdAt: string;
  ownerId?: string;
}

export interface FontAsset {
  id: string;
  name: string;
  family: string;
  format: 'ttf' | 'otf' | 'woff' | 'woff2' | 'builtin';
  fileSizeBytes: number;
  cssUrl?: string;
  downloadUrl?: string;
  isBuiltin?: boolean;
  addedAt: string;
}

export type ShareScope = 'book' | 'series' | 'collection' | 'author';

export interface ShareLink {
  token: string;
  scope: ShareScope;
  createdByUserId: string;
  createdAt: string;
  bookId?: string;
  seriesName?: string;
  collectionId?: string;
  authorName?: string;
}

export interface LibrarySnapshot {
  books: Book[];
  profiles: Profile[];
  collections: Collection[];
  progress: ReadingProgress[];
  fonts: FontAsset[];
  users?: UserAccount[];
  adminConfigured?: boolean;
  shareLinks?: ShareLink[];
  appName?: string;
}

export interface ShareClaimResult {
  scope: ShareScope;
  label: string;
  addedCount: number;
  skippedCount: number;
  addedTitles: string[];
  snapshot: LibrarySnapshot;
}

export interface InternetMetadataResult {
  key: string;
  title: string;
  author: string;
  publishedYear?: string;
  publisher?: string;
  isbn?: string;
  language?: string;
  description?: string;
  coverUrl?: string;
  previewDataUrl?: string;
  subjects?: string[];
  source?: string;
  editionTitle?: string;
  coverOnly?: boolean;
}
