'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import ImageModal from '../components/ImageModal';
import { getFullUrl } from '../utils/baseUrl';
import { copyToClipboard } from '../utils/clipboard';
import { lockBodyScroll } from '../utils/scrollLock';
import { showToast } from './ToastContainer';
import type { UploadResult } from '../types';
import {
  ImageIcon,
  Cross1Icon,
  ExclamationTriangleIcon,
  CopyIcon,
} from './ui/icons';

interface ImageSidebarProps {
  isOpen: boolean;
  results: UploadResult[];
  onClose: () => void;
  onDelete?: (id: string) => Promise<void>;
}

export default function ImageSidebar({
  isOpen,
  results,
  onClose,
  onDelete,
}: ImageSidebarProps) {
  const [selectedImage, setSelectedImage] = useState<UploadResult | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [tab, setTab] = useState<'all' | 'success' | 'error'>('all');

  useEffect(() => {
    if (!isOpen) return;
    return lockBodyScroll();
  }, [isOpen]);

  const successResults = results.filter((result) => result.status === 'success');
  const errorResults = results.filter((result) => result.status === 'error');

  const displayResults =
    tab === 'all' ? results : tab === 'success' ? successResults : errorResults;

  const handleQuickCopy = async (e: React.MouseEvent, result: UploadResult) => {
    e.stopPropagation();
    const url = getFullUrl(result.urls?.webp || result.urls?.original || '');
    if (!url) {
      showToast('没有可复制的链接', 'error');
      return;
    }
    const ok = await copyToClipboard(url);
    showToast(ok ? '已复制链接' : '复制失败', ok ? 'success' : 'error');
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              key="sidebar-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px] z-30 overscroll-contain"
              onClick={onClose}
            />
            <motion.aside
              key="sidebar-panel"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 320 }}
              className="if-panel fixed top-0 right-0 w-full sm:w-[24rem] h-full shadow-2xl z-40 border-l overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between px-5 h-16 border-b border-[color:var(--line)]">
                <h2 className="text-sm font-semibold text-[color:var(--fg)] flex items-center gap-2">
                  <span>上传结果</span>
                  <span className="text-xs px-2 py-0.5 rounded-lg bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] tabular-nums">
                    {results.length}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭上传结果"
                  className="if-icon-btn h-8 w-8"
                >
                  <Cross1Icon className="h-4 w-4" />
                </button>
              </div>

              <div className="flex gap-1 p-2 border-b border-[color:var(--line)]">
                {(
                  [
                    { key: 'all', label: `全部 ${results.length}` },
                    { key: 'success', label: `成功 ${successResults.length}` },
                    { key: 'error', label: `失败 ${errorResults.length}` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      tab === t.key
                        ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent-text)]'
                        : 'text-[color:var(--fg-muted)] hover:bg-[color:var(--hover-bg)] hover:text-[color:var(--fg)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div
                data-scroll-allow="true"
                className="flex-1 overflow-y-auto p-4 thin-scrollbar overscroll-contain"
              >
                {displayResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center text-[color:var(--fg-subtle)]">
                    <ImageIcon className="h-9 w-9 mb-2 opacity-40" />
                    <p className="text-xs">暂无记录</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {displayResults.map((result, index) => (
                      <motion.div
                        key={result.id || `${result.filename}-${index}`}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: Math.min(index * 0.03, 0.2) }}
                        className={
                          result.status === 'success'
                            ? 'if-card cursor-pointer group'
                            : 'rounded-xl p-3 border border-rose-400/35 bg-rose-500/10'
                        }
                        onClick={() => {
                          if (result.status === 'success') {
                            setSelectedImage(result);
                            setShowModal(true);
                          }
                        }}
                      >
                        {result.status === 'success' ? (
                          <div className="aspect-square relative">
                            {result.urls?.original && (
                              <Image
                                src={getFullUrl(result.urls.webp || result.urls.original)}
                                alt={result.filename}
                                fill
                                className="object-cover group-hover:scale-105 transition-transform duration-300"
                                sizes="(max-width: 768px) 50vw, 200px"
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                            <button
                              type="button"
                              onClick={(e) => handleQuickCopy(e, result)}
                              aria-label="复制图片链接"
                              title="复制链接"
                              className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/50 hover:bg-black/75 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <CopyIcon className="h-3.5 w-3.5" />
                            </button>
                            <p
                              className="absolute inset-x-0 bottom-0 p-2 text-[11px] font-medium text-white truncate opacity-0 group-hover:opacity-100 transition-opacity"
                              title={result.filename}
                            >
                              {result.filename}
                            </p>
                          </div>
                        ) : (
                          <div className="h-full flex items-start gap-2 min-h-[6rem]">
                            <ExclamationTriangleIcon className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p
                                className="text-xs font-medium text-rose-600 dark:text-rose-300 truncate"
                                title={result.filename}
                              >
                                {result.filename}
                              </p>
                              <p className="text-[11px] text-rose-600/80 dark:text-rose-300/80 mt-1 break-words leading-relaxed">
                                {result.message || '上传失败'}
                              </p>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <ImageModal
        image={
          selectedImage && selectedImage.status === 'success'
            ? (selectedImage as UploadResult & { status: 'success' })
            : null
        }
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onDelete={onDelete}
      />
    </>
  );
}
