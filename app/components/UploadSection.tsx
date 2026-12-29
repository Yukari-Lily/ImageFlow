'use client';

import React, { useEffect, useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import UploadDropzone from './upload/UploadDropzone';
import ExpirySelector from './ExpirySelector';
import TagSelector from './upload/TagSelector';
import UploadProgress from './UploadProgress';
import { formatFileSize } from '../utils/imageUtils';
import {
  Cross1Icon,
  ExclamationTriangleIcon,
  ImageIcon,
  Spinner,
  UploadIcon,
  TrashIcon,
} from '../components/ui/icons';
import type { PendingUploadFile } from '../types';

function PendingThumb({
  item,
  onRemove,
  disabled,
}: {
  item: PendingUploadFile;
  onRemove: (id: string) => void;
  disabled: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!item.file.type.startsWith('image/')) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(item.file);
    setUrl(objectUrl);
    setFailed(false);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [item.file]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.16 }}
      className="if-card group relative"
    >
      <div className="aspect-square relative flex items-center justify-center overflow-hidden">
        {url && !failed ? (
          <img
            src={url}
            alt={item.file.name}
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <ImageIcon className="h-6 w-6 text-[color:var(--fg-subtle)]" />
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => onRemove(item.id)}
          aria-label={`移除 ${item.file.name}`}
          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/55 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-black/75 transition-all disabled:opacity-30"
        >
          <Cross1Icon className="h-3 w-3" />
        </button>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 px-2.5 py-2 bg-gradient-to-t from-black/70 to-transparent text-white opacity-0 group-hover:opacity-100 transition-opacity">
          <p className="text-[11px] font-medium truncate">{item.file.name}</p>
          <p className="text-[10px] text-white/75 tabular-nums">{formatFileSize(item.file.size)}</p>
        </div>
      </div>
    </motion.div>
  );
}

interface UploadSectionProps {
  files: PendingUploadFile[];
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (id: string) => void;
  onRemoveAll: () => void;
  onUpload: () => Promise<void>;
  isUploading: boolean;
  uploadProgress: number;
  maxUploadCount: number;
  exceedsLimit: boolean;
  setExpiryMinutes: React.Dispatch<React.SetStateAction<number>>;
  selectedTags: string[];
  availableTags: string[];
  onTagsChange: (tags: string[]) => void;
}

export default function UploadSection({
  files,
  onAddFiles,
  onRemoveFile,
  onRemoveAll,
  onUpload,
  isUploading,
  uploadProgress,
  maxUploadCount,
  exceedsLimit,
  setExpiryMinutes,
  selectedTags,
  availableTags,
  onTagsChange,
}: UploadSectionProps) {
  const handlePaste = useCallback(
    (e: ClipboardEvent) => {
      if (isUploading || !e.clipboardData) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < e.clipboardData.items.length; i++) {
        const item = e.clipboardData.items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0) {
        onAddFiles(imageFiles);
      }
    },
    [isUploading, onAddFiles]
  );

  useEffect(() => {
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('paste', handlePaste);
    };
  }, [handlePaste]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0 || isUploading) return;
    await onUpload();
  };

  const totalBytes = files.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-stretch"
    >
      {/* 左侧主区：拖拽框 + 缩略图队列 */}
      <div className="if-surface rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
        <UploadDropzone
          onFilesSelected={onAddFiles}
          maxUploadCount={maxUploadCount}
          disabled={isUploading}
          compact={files.length > 0}
        />

        {exceedsLimit && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
            <ExclamationTriangleIcon className="h-4 w-4 shrink-0" />
            <span>单次最多 {maxUploadCount} 张，已自动保留前 {maxUploadCount} 张。</span>
          </div>
        )}

        <AnimatePresence initial={false}>
          {files.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between text-xs text-[color:var(--fg-muted)] px-0.5">
                <span className="tabular-nums">
                  已选 {files.length} / {maxUploadCount} 张 · {formatFileSize(totalBytes)}
                </span>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={onRemoveAll}
                  className="inline-flex items-center gap-1 hover:text-rose-400 transition-colors disabled:opacity-40"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  清空
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-3">
                <AnimatePresence initial={false}>
                  {files.map((item) => (
                    <PendingThumb
                      key={item.id}
                      item={item}
                      onRemove={onRemoveFile}
                      disabled={isUploading}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 右侧参数与提交面板 */}
      <aside className="if-surface rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between pb-3.5 border-b border-[color:var(--line)]">
          <h2 className="text-sm font-semibold text-[color:var(--fg)]">
            上传选项
          </h2>
          <span className="text-xs text-[color:var(--fg-subtle)] tabular-nums">
            {files.length} / {maxUploadCount}
          </span>
        </div>

        <div className="space-y-4">
          <ExpirySelector onChange={setExpiryMinutes} />
          <TagSelector
            selectedTags={selectedTags}
            availableTags={availableTags}
            onTagsChange={onTagsChange}
          />
        </div>

        {isUploading && <UploadProgress progress={uploadProgress} />}

        <button
          type="submit"
          disabled={files.length === 0 || isUploading}
          className="if-btn-primary mt-auto w-full py-2.5 text-sm flex items-center justify-center gap-2"
        >
          {isUploading ? (
            <>
              <Spinner className="h-4 w-4" />
              <span>上传中</span>
            </>
          ) : (
            <>
              <UploadIcon className="h-4 w-4" />
              <span>{files.length > 0 ? `开始上传 (${files.length})` : '开始上传'}</span>
            </>
          )}
        </button>
      </aside>
    </form>
  );
}
