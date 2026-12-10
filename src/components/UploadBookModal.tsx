import { FileText, X } from 'lucide-react';
import { useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type { Collection } from '../types.ts';
import { formatBytes } from '../utils/format.ts';
import { IconUpload } from './AppIcons.tsx';

interface UploadBookModalProps {
  collections: Collection[];
  initialFiles?: File[];
  onUpload: (payload: {
    filename: string;
    base64: string;
    title?: string;
    author?: string;
    series?: string;
    collectionIds?: string[];
  }) => Promise<void>;
  onClose: () => void;
  lang: LanguageCode;
}

export function UploadBookModal({
  collections,
  initialFiles = [],
  onUpload,
  onClose,
  lang,
}: UploadBookModalProps) {
  const t = translations[lang];
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [customTitle, setCustomTitle] = useState('');
  const [customAuthor, setCustomAuthor] = useState('');
  const [customSeries, setCustomSeries] = useState('');
  const [selectedCollections, setSelectedCollections] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const readFileBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const base64 = await readFileBase64(file);
        await onUpload({
          filename: file.name,
          base64,
          title: files.length === 1 && customTitle.trim() ? customTitle.trim() : undefined,
          author: files.length === 1 && customAuthor.trim() ? customAuthor.trim() : undefined,
          series: customSeries.trim() || undefined,
          collectionIds: selectedCollections,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg rounded-2xl bg-[var(--t-surface)] border border-[var(--t-border)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--t-border)]">
          <h2 className="font-display text-lg font-semibold text-[var(--t-text)]">
            {t.upload.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[var(--t-text-muted)] hover:text-[var(--t-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <label className="block rounded-xl border-2 border-dashed border-[var(--t-border)] hover:border-[var(--t-border-hover)] bg-[var(--t-surface-alt)] p-7 text-center cursor-pointer transition-colors">
            <IconUpload className="h-7 w-7 mx-auto text-[var(--t-text-secondary)] mb-2" />
            <div className="text-sm font-medium text-[var(--t-text)]">
              {t.upload.dropzone}
            </div>
            <input
              type="file"
              accept=".epub,.fb2,.fb2.zip,.mobi,.prc,.azw,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) setFiles(Array.from(e.target.files));
              }}
            />
          </label>

          {files.length > 0 && (
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {files.map((f) => (
                <div
                  key={f.name}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-xs"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-[var(--t-text-secondary)] shrink-0" />
                    <span className="truncate font-medium text-[var(--t-text)]">
                      {f.name}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-[var(--t-text-muted)] ml-2 shrink-0">
                    {formatBytes(f.size)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {files.length <= 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
                  {t.bookModal.title}
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
                  {t.bookModal.author}
                </label>
                <input
                  type="text"
                  value={customAuthor}
                  onChange={(e) => setCustomAuthor(e.target.value)}
                  placeholder="Auto"
                  className="w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
              {t.bookModal.series}
            </label>
            <input
              type="text"
              value={customSeries}
              onChange={(e) => setCustomSeries(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]"
            />
          </div>

          {collections.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {collections.map((col) => {
                const active = selectedCollections.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() =>
                      setSelectedCollections((prev) =>
                        active ? prev.filter((id) => id !== col.id) : [...prev, col.id]
                      )
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-medium border ${
                      active
                        ? 'bg-[var(--t-accent)] border-[var(--t-accent)] text-[var(--t-accent-ink)]'
                        : 'bg-[var(--t-surface-alt)] border-[var(--t-border)] text-[var(--t-text-secondary)]'
                    }`}
                  >
                    {col.name}
                  </button>
                );
              })}
            </div>
          )}

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-9 rounded-lg border border-[var(--t-border)] text-xs font-medium text-[var(--t-text-secondary)] hover:bg-[var(--t-hover)]"
            >
              {t.upload.cancel}
            </button>
            <button
              type="submit"
              disabled={files.length === 0 || uploading}
              className="px-5 h-9 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium disabled:opacity-50"
            >
              {uploading ? t.upload.importing : t.upload.importBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
