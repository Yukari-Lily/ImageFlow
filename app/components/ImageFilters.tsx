'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import type { ImageFiltersProps } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../utils/request';
import { ChevronDownIcon, MagnifyingGlassIcon, Cross1Icon } from './ui/icons';

interface ExtendedImageFiltersProps extends ImageFiltersProps {
  totalCount?: number;
  showCount?: boolean;
  isKeyVerified?: boolean;
}

const FORMAT_OPTIONS = [
  { value: 'webp', label: '图片' },
  { value: 'gif', label: 'GIF' },
] as const;

const ORIENTATION_OPTIONS = [
  { value: 'all', label: '全部方向' },
  { value: 'landscape', label: '横向' },
  { value: 'portrait', label: '纵向' },
] as const;

export default function ImageFilters({
  value,
  onFilterChange,
  totalCount = 0,
  showCount = false,
  isKeyVerified = true,
}: ExtendedImageFiltersProps) {
  const { format, orientation, tag } = value;
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isTagOpen, setIsTagOpen] = useState(false);
  const tagDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isKeyVerified) {
      setAvailableTags([]);
      return;
    }
    const fetchTags = async () => {
      try {
        const response = await api.get<{ tags: string[] }>('/api/tags');
        if (Array.isArray(response?.tags)) {
          setAvailableTags(response.tags);
        }
      } catch (error) {
        console.error('获取标签失败:', error);
      }
    };
    fetchTags();
  }, [isKeyVerified]);

  useEffect(() => {
    if (!isTagOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        tagDropdownRef.current &&
        !tagDropdownRef.current.contains(event.target as Node)
      ) {
        setIsTagOpen(false);
        setSearchQuery('');
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTagOpen(false);
        setSearchQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isTagOpen]);

  const filteredTags = useMemo(
    () =>
      searchQuery.trim() === ''
        ? availableTags
        : availableTags.filter((t) =>
            t.toLowerCase().includes(searchQuery.toLowerCase())
          ),
    [availableTags, searchQuery]
  );

  const hasCustomFilter = format !== 'webp' || orientation !== 'all' || tag !== '';

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {/* 格式 */}
        <div className="inline-flex items-center p-0.5 rounded-xl bg-[color:var(--surface-muted)] border border-[color:var(--line)]">
          {FORMAT_OPTIONS.map((opt) => {
            const active = format === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onFilterChange(opt.value, orientation, tag)}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium border ${
                  active
                    ? 'bg-[color:var(--accent-soft)] border-indigo-400/25 text-[color:var(--accent-text)]'
                    : 'border-transparent text-[color:var(--fg-muted)] hover:text-[color:var(--fg)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 方向 */}
        <div className="inline-flex items-center p-0.5 rounded-xl bg-[color:var(--surface-muted)] border border-[color:var(--line)]">
          {ORIENTATION_OPTIONS.map((opt) => {
            const active = orientation === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onFilterChange(format, opt.value, tag)}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium border ${
                  active
                    ? 'bg-[color:var(--accent-soft)] border-indigo-400/25 text-[color:var(--accent-text)]'
                    : 'border-transparent text-[color:var(--fg-muted)] hover:text-[color:var(--fg)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 标签 */}
        <div className="relative" ref={tagDropdownRef}>
          <button
            type="button"
            onClick={() => {
              setIsTagOpen((prev) => !prev);
              setSearchQuery('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border font-medium transition-all ${
              tag
                ? 'border-indigo-400/45 bg-[color:var(--accent-soft)] text-[color:var(--accent-text)]'
                : 'border-[color:var(--line)] bg-[color:var(--surface-muted)] text-[color:var(--fg-muted)] hover:text-[color:var(--fg)] hover:border-indigo-400/40'
            }`}
          >
            <span>{tag ? `#${tag}` : '标签'}</span>
            <ChevronDownIcon
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                isTagOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence>
            {isTagOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.14 }}
                className="if-panel absolute left-0 top-full mt-2 w-56 rounded-xl shadow-2xl z-40 overflow-hidden"
              >
                <div className="p-2 border-b border-[color:var(--line)]">
                  <div className="relative">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜索标签..."
                      className="if-input w-full pl-7 pr-2.5 py-1.5 text-xs"
                      autoFocus
                    />
                    <MagnifyingGlassIcon className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-[color:var(--fg-subtle)]" />
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto thin-scrollbar overscroll-contain p-1">
                  <button
                    type="button"
                    onClick={() => {
                      onFilterChange(format, orientation, '');
                      setIsTagOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full px-3 py-1.5 rounded-lg text-xs text-left transition-colors ${
                      tag === ''
                        ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] font-medium'
                        : 'text-[color:var(--fg)] hover:bg-[color:var(--hover-bg)]'
                    }`}
                  >
                    全部标签
                  </button>
                  {filteredTags.map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => {
                        onFilterChange(format, orientation, t);
                        setIsTagOpen(false);
                        setSearchQuery('');
                      }}
                      className={`w-full px-3 py-1.5 rounded-lg text-xs text-left transition-colors ${
                        tag === t
                          ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] font-medium'
                          : 'text-[color:var(--fg)] hover:bg-[color:var(--hover-bg)]'
                      }`}
                    >
                      #{t}
                    </button>
                  ))}
                  {filteredTags.length === 0 && (
                    <div className="px-3 py-3 text-xs text-[color:var(--fg-subtle)] text-center">
                      无匹配标签
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {hasCustomFilter && (
          <button
            type="button"
            onClick={() => onFilterChange('webp', 'all', '')}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-[color:var(--fg-subtle)] hover:text-[color:var(--fg)] transition-colors"
          >
            <Cross1Icon className="h-3 w-3" />
            重置
          </button>
        )}
      </div>

      {showCount && (
        <span className="text-xs text-[color:var(--fg-subtle)] tabular-nums">
          共 {totalCount} 张
        </span>
      )}
    </div>
  );
}
