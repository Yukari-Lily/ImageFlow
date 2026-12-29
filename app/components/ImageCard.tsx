'use client';

import Image from 'next/image';
import { useState, useCallback, useEffect, useRef, memo } from 'react';
import type { ImageFile } from '../types';
import { getFullUrl } from '../utils/baseUrl';
import { getFormatLabel, getOrientationLabel } from '../utils/imageUtils';
import ContextMenu, { ContextMenuGroup } from './ContextMenu';
import { showToast } from './ToastContainer';
import {
  copyOriginalUrl,
  copyWebpUrl,
  copyAvifUrl,
  copyMarkdownLink,
  copyHtmlImgTag,
} from '../utils/copyImageUtils';
import { copyToClipboard } from '../utils/clipboard';
import {
  ClipboardCopyIcon,
  EyeOpenIcon,
  TrashIcon,
  FileIcon,
  CheckIcon,
  Cross1Icon,
  CopyIcon,
} from './ui/icons';

function getCardAspectStyle(image: ImageFile): React.CSSProperties {
  if (image.width && image.height && image.width > 0 && image.height > 0) {
    const raw = image.width / image.height;
    const clamped = Math.min(2.2, Math.max(0.55, raw));
    return { aspectRatio: `${clamped}` };
  }
  switch (image.orientation.toLowerCase()) {
    case 'portrait':
      return { aspectRatio: '3 / 4' };
    case 'landscape':
      return { aspectRatio: '4 / 3' };
    case 'square':
      return { aspectRatio: '1 / 1' };
    default:
      return { aspectRatio: '4 / 3' };
  }
}

const ImageCard = memo(function ImageCard({
  image,
  onSelect,
  onDelete,
}: {
  image: ImageFile;
  onSelect: (image: ImageFile) => void;
  onDelete: (id: string) => Promise<void>;
}) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isGif = image.format.toLowerCase() === 'gif';

  const [contextMenu, setContextMenu] = useState({
    isOpen: false,
    x: 0,
    y: 0,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleImageLoad = useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleImageError = useCallback(() => {
    setIsLoading(false);
    setHasError(true);
  }, []);

  const handleOpen = useCallback(() => {
    onSelect(image);
  }, [onSelect, image]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setContextMenu({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
    });
  };

  const closeContextMenu = useCallback(() => {
    setContextMenu((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const handleCopy = async (type: string) => {
    try {
      let success = false;
      switch (type) {
        case 'original':
          success = await copyOriginalUrl(image);
          break;
        case 'webp':
          success = await copyWebpUrl(image);
          break;
        case 'avif':
          success = await copyAvifUrl(image);
          break;
        case 'markdown':
          success = await copyMarkdownLink(image);
          break;
        case 'html':
          success = await copyHtmlImgTag(image);
          break;
      }
      showToast(success ? '已复制' : '复制失败', success ? 'success' : 'error');
    } catch (error) {
      showToast('复制失败', 'error');
      console.error('复制错误:', error);
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await onDelete(image.id);
    } catch (error) {
      console.error('删除失败:', error);
    }
  };

  const menuGroups: ContextMenuGroup[] = [
    {
      id: 'copy',
      items: [
        {
          id: 'copy-original',
          label: `复制原始链接 (${image.format.toUpperCase()})`,
          onClick: () => handleCopy('original'),
          icon: <ClipboardCopyIcon className="h-3.5 w-3.5" />,
        },
        {
          id: 'copy-webp',
          label: '复制 WebP 链接',
          onClick: () => handleCopy('webp'),
          icon: <ClipboardCopyIcon className="h-3.5 w-3.5" />,
          disabled: !image.urls?.webp,
        },
        {
          id: 'copy-avif',
          label: '复制 AVIF 链接',
          onClick: () => handleCopy('avif'),
          icon: <ClipboardCopyIcon className="h-3.5 w-3.5" />,
          disabled: !image.urls?.avif,
        },
      ],
    },
    {
      id: 'format',
      items: [
        {
          id: 'copy-markdown',
          label: '复制 Markdown',
          onClick: () => handleCopy('markdown'),
          icon: <FileIcon className="h-3.5 w-3.5" />,
        },
        {
          id: 'copy-html',
          label: '复制 HTML',
          onClick: () => handleCopy('html'),
          icon: <FileIcon className="h-3.5 w-3.5" />,
        },
      ],
    },
    {
      id: 'actions',
      items: [
        {
          id: 'preview',
          label: '大图查看',
          onClick: handleOpen,
          icon: <EyeOpenIcon className="h-3.5 w-3.5" />,
        },
        {
          id: 'delete',
          label: '删除图片',
          onClick: handleDelete,
          danger: true,
          icon: <TrashIcon className="h-3.5 w-3.5" />,
        },
      ],
    },
  ];

  const displaySrc = getFullUrl(isGif ? image.url : image.urls?.webp || image.url);
  const metaText = [
    getFormatLabel(image.format),
    image.width && image.height
      ? `${image.width}×${image.height}`
      : getOrientationLabel(image.orientation),
  ].join(' · ');

  return (
    <>
      <figure
        className="if-card group relative cursor-pointer m-0"
        onClick={handleOpen}
        onContextMenu={handleContextMenu}
      >
        <div
          className="relative overflow-hidden w-full"
          style={getCardAspectStyle(image)}
        >
          {isLoading && !hasError && (
            <div className="absolute inset-0 skeleton-shimmer" />
          )}

          {hasError ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-[color:var(--fg-subtle)] p-4 text-center">
              <FileIcon className="h-6 w-6 mb-1.5 opacity-60" />
              <span className="text-xs">无法加载</span>
            </div>
          ) : isGif ? (
            <img
              src={displaySrc}
              alt={image.filename}
              loading="lazy"
              onLoad={handleImageLoad}
              onError={handleImageError}
              className={`w-full h-full object-cover transition-[transform,opacity] duration-500 ease-out group-hover:scale-[1.03] ${
                isLoading ? 'opacity-0' : 'opacity-100'
              }`}
            />
          ) : (
            <Image
              src={displaySrc}
              alt={image.filename}
              fill
              loading="lazy"
              onLoad={handleImageLoad}
              onError={handleImageError}
              className={`object-cover w-full h-full transition-[transform,opacity] duration-500 ease-out group-hover:scale-[1.03] ${
                isLoading ? 'opacity-0' : 'opacity-100'
              }`}
              sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
              quality={82}
            />
          )}

          {/* 平时画面完全干净；仅 GIF 动图留一枚小巧透明角标 */}
          {isGif && !isLoading && (
            <span className="absolute top-2.5 left-2.5 text-[10px] font-semibold tracking-wider px-2 py-0.5 rounded-lg bg-black/50 text-white/95 backdrop-blur-sm pointer-events-none">
              GIF
            </span>
          )}

          {/* 悬停浮现：底边柔暗渐变 + 文件名/尺寸 + 复制按钮 */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/72 via-black/30 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200" />

          <div className="absolute inset-x-0 bottom-0 p-3 flex items-end justify-between gap-2 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200">
            <div className="min-w-0 text-white pointer-events-none">
              <p className="text-xs font-medium truncate drop-shadow-sm" title={image.filename}>
                {image.filename}
              </p>
              <p className="text-[10px] text-white/75 tabular-nums mt-0.5">
                {metaText}
              </p>
            </div>

            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation();
                if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
                try {
                  const success = await copyToClipboard(
                    getFullUrl(image.urls?.webp || image.url)
                  );
                  setCopyStatus(success ? 'copied' : 'error');
                  showToast(success ? '已复制链接' : '复制失败', success ? 'success' : 'error');
                } catch {
                  setCopyStatus('error');
                  showToast('复制失败', 'error');
                }
                copyTimerRef.current = setTimeout(() => setCopyStatus('idle'), 1800);
              }}
              aria-label="复制图片链接"
              title="复制链接"
              className="shrink-0 p-2 rounded-lg bg-white/18 hover:bg-white/32 backdrop-blur-md text-white transition-colors"
            >
              {copyStatus === 'idle' && <CopyIcon className="h-3.5 w-3.5" />}
              {copyStatus === 'copied' && (
                <CheckIcon className="h-3.5 w-3.5 text-emerald-300" />
              )}
              {copyStatus === 'error' && (
                <Cross1Icon className="h-3.5 w-3.5 text-rose-300" />
              )}
            </button>
          </div>
        </div>
      </figure>

      <ContextMenu
        items={menuGroups}
        isOpen={contextMenu.isOpen}
        x={contextMenu.x}
        y={contextMenu.y}
        onClose={closeContextMenu}
      />
    </>
  );
});

export default ImageCard;
