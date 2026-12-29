'use client';

import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ImageModalItem } from '../types';
import { ImageInfo } from './ImageInfo';
import { ImageUrls } from './ImageUrls';
import { DeleteConfirm } from './DeleteConfirm';
import { getFullUrl } from '../utils/baseUrl';
import ImageLightbox from './ImageLightbox';
import { lockBodyScroll } from '../utils/scrollLock';
import { Cross1Icon, TrashIcon } from './ui/icons';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ImageModalProps {
  image: ImageModalItem | null;
  isOpen: boolean;
  onClose: () => void;
  onDelete?: (id: string) => Promise<void>;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

export default function ImageModal({
  image,
  isOpen,
  onClose,
  onDelete,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
}: ImageModalProps) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showLightbox, setShowLightbox] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setShowDeleteConfirm(false);
      setIsDeleting(false);
      setShowLightbox(false);
      return;
    }
    return lockBodyScroll();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (showLightbox) return;
      if (e.key === 'Escape' && !isDeleting) {
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft' && hasPrev && onPrev && !showDeleteConfirm) {
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext && onNext && !showDeleteConfirm) {
        onNext();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, isDeleting, showDeleteConfirm, showLightbox, hasPrev, hasNext, onPrev, onNext]);

  const handleDelete = async () => {
    if (!image || !onDelete || !image.id) return;

    try {
      setIsDeleting(true);
      await onDelete(image.id);
      setShowDeleteConfirm(false);
      onClose();
    } catch (err) {
      console.error('删除失败:', err);
      setShowDeleteConfirm(false);
    } finally {
      setIsDeleting(false);
    }
  };

  if (!image) return null;

  const canDelete = Boolean(onDelete && image.id);
  const isImageFile = 'url' in image;
  const imageUrl = getFullUrl(
    isImageFile
      ? image.urls?.original || image.url
      : image.urls?.original || ''
  );

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="image-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm overscroll-contain"
            onClick={() => !isDeleting && onClose()}
          >
            <motion.div
              key="image-modal-panel"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="if-panel relative rounded-2xl overflow-hidden w-full max-w-6xl max-h-[90vh] shadow-2xl grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 左侧展画区 */}
              <div className="relative bg-[#0d0f1a] flex items-center justify-center min-h-[36vh] lg:min-h-[72vh] max-h-[52vh] lg:max-h-[90vh] overflow-hidden group">
                <img
                  key={imageUrl}
                  src={imageUrl}
                  alt={image.filename}
                  onClick={() => setShowLightbox(true)}
                  className="max-w-full max-h-[52vh] lg:max-h-[86vh] object-contain cursor-zoom-in select-none"
                  draggable={false}
                />

                {hasPrev && onPrev && (
                  <button
                    type="button"
                    onClick={onPrev}
                    aria-label="上一张"
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-xl bg-black/45 hover:bg-black/75 text-white backdrop-blur-sm opacity-75 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}

                {hasNext && onNext && (
                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="下一张"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-xl bg-black/45 hover:bg-black/75 text-white backdrop-blur-sm opacity-75 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}

                <span className="pointer-events-none absolute bottom-3 right-3 text-[11px] px-2.5 py-1 rounded-lg bg-black/50 text-white/85 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity">
                  点击放大
                </span>
              </div>

              {/* 右侧信息与链接栏 */}
              <div className="flex flex-col max-h-[42vh] lg:max-h-[90vh] border-t lg:border-t-0 lg:border-l border-[color:var(--line)]">
                <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[color:var(--line)]">
                  <h3
                    className="text-sm font-semibold text-[color:var(--fg)] break-all leading-snug line-clamp-2"
                    title={image.filename}
                  >
                    {image.filename}
                  </h3>
                  <button
                    type="button"
                    aria-label="关闭弹窗"
                    onClick={onClose}
                    className="if-icon-btn h-8 w-8 shrink-0 -mr-1 -mt-0.5"
                  >
                    <Cross1Icon className="h-4 w-4" />
                  </button>
                </div>

                <div
                  data-scroll-allow="true"
                  className="flex-1 overflow-y-auto px-5 py-4 space-y-5 thin-scrollbar overscroll-contain"
                >
                  <ImageInfo image={image} />

                  <div className="pt-4 border-t border-[color:var(--line)]">
                    <p className="text-xs font-medium text-[color:var(--fg-muted)] mb-2.5">
                      复制链接
                    </p>
                    <ImageUrls image={image} />
                  </div>
                </div>

                {canDelete && (
                  <div className="px-5 py-3 border-t border-[color:var(--line)] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-500 hover:text-rose-400 transition-colors py-1"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                      删除图片
                    </button>
                    {(hasPrev || hasNext) && (
                      <span className="text-[11px] text-[color:var(--fg-subtle)] hidden lg:inline">
                        ← → 翻页
                      </span>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <DeleteConfirm
        isOpen={showDeleteConfirm}
        isDeleting={isDeleting}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
      />

      <ImageLightbox
        src={imageUrl}
        alt={image.filename}
        isOpen={showLightbox}
        onClose={() => setShowLightbox(false)}
      />
    </>
  );
}
