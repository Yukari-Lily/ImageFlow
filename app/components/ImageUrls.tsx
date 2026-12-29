'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import type { ImageModalItem } from '../types';
import { buildMarkdownLink } from '../utils/imageUtils';
import { buildHtmlImgTag } from '../utils/copyImageUtils';
import { copyToClipboard } from '../utils/clipboard';
import { getFullUrl } from '../utils/baseUrl';
import { showToast } from './ToastContainer';
import { CheckIcon, CopyIcon } from './ui/icons';

interface UrlRowProps {
  label: string;
  value: string;
  type: string;
  copied: boolean;
  onCopy: (text: string, type: string) => void;
}

const UrlRow = ({ label, value, type, copied, onCopy }: UrlRowProps) => (
  <button
    type="button"
    onClick={() => onCopy(value, type)}
    className={`w-full text-left rounded-xl px-3 py-2 flex items-center gap-2.5 border transition-colors group ${
      copied
        ? 'border-emerald-500/40 bg-emerald-500/10'
        : 'border-[color:var(--line)] hover:border-[color:var(--accent)] hover:bg-[color:var(--hover-bg)]'
    }`}
    aria-label={`复制 ${label}`}
  >
    <span className="text-[11px] font-medium text-[color:var(--fg-muted)] shrink-0 w-16">
      {label}
    </span>
    <span className="flex-1 min-w-0 text-[11px] font-mono text-[color:var(--fg)] opacity-80 truncate">
      {value}
    </span>
    <span
      className={`shrink-0 transition-colors ${
        copied
          ? 'text-emerald-500'
          : 'text-[color:var(--fg-subtle)] group-hover:text-[color:var(--accent-text)]'
      }`}
    >
      {copied ? <CheckIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
    </span>
  </button>
);

interface ImageUrlsProps {
  image: ImageModalItem;
}

export const ImageUrls = ({ image }: ImageUrlsProps) => {
  const [copyStates, setCopyStates] = useState<Record<string, boolean>>({});
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  const handleCopy = useCallback((text: string, type: string) => {
    if (!text) return;
    copyToClipboard(text)
      .then((success) => {
        if (success) {
          setCopyStates((prev) => ({ ...prev, [type]: true }));
          showToast('已复制', 'success');
          if (timersRef.current[type]) {
            clearTimeout(timersRef.current[type]);
          }
          timersRef.current[type] = setTimeout(() => {
            setCopyStates((prev) => ({ ...prev, [type]: false }));
            delete timersRef.current[type];
          }, 1600);
        } else {
          showToast('复制失败', 'error');
        }
      })
      .catch((err) => {
        console.error('复制失败:', err);
        showToast('复制失败', 'error');
      });
  }, []);

  const isImageFile = 'url' in image;
  const originalUrl = getFullUrl(
    image.urls?.original || (isImageFile ? image.url : '')
  );
  const webpUrl = getFullUrl(image.urls?.webp || '');
  const avifUrl = getFullUrl(image.urls?.avif || '');
  const format = (image.format || '').toLowerCase();

  const preferredUrl =
    format === 'webp' && webpUrl
      ? webpUrl
      : format === 'avif' && avifUrl
      ? avifUrl
      : originalUrl || webpUrl || avifUrl;

  const markdownLink = preferredUrl
    ? buildMarkdownLink(preferredUrl, image.filename)
    : '';
  const htmlTag = preferredUrl
    ? buildHtmlImgTag(preferredUrl, image.filename)
    : '';

  return (
    <div className="space-y-1.5">
      {format !== 'gif' && webpUrl && (
        <UrlRow
          label="WebP"
          value={webpUrl}
          type="webp"
          copied={Boolean(copyStates.webp)}
          onCopy={handleCopy}
        />
      )}
      {format !== 'gif' && avifUrl && (
        <UrlRow
          label="AVIF"
          value={avifUrl}
          type="avif"
          copied={Boolean(copyStates.avif)}
          onCopy={handleCopy}
        />
      )}
      {originalUrl && (
        <UrlRow
          label={format === 'gif' ? 'GIF' : '原图'}
          value={originalUrl}
          type="original"
          copied={Boolean(copyStates.original)}
          onCopy={handleCopy}
        />
      )}
      {markdownLink && (
        <UrlRow
          label="Markdown"
          value={markdownLink}
          type="markdown"
          copied={Boolean(copyStates.markdown)}
          onCopy={handleCopy}
        />
      )}
      {htmlTag && (
        <UrlRow
          label="HTML"
          value={htmlTag}
          type="html"
          copied={Boolean(copyStates.html)}
          onCopy={handleCopy}
        />
      )}
    </div>
  );
};
