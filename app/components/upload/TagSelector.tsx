'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TagIcon, PlusIcon, Cross1Icon } from '../ui/icons';
import { SelectMenu } from '../ui/SelectMenu';

interface TagSelectorProps {
  selectedTags: string[];
  availableTags: string[];
  onTagsChange: (tags: string[]) => void;
}

export default function TagSelector({
  selectedTags,
  availableTags,
  onTagsChange,
}: TagSelectorProps) {
  const [inputTag, setInputTag] = useState('');

  const handleTagPick = (tag: string) => {
    if (tag && !selectedTags.includes(tag)) {
      onTagsChange([...selectedTags, tag]);
    }
  };

  const handleRemoveTag = (tag: string) => {
    onTagsChange(selectedTags.filter((t) => t !== tag));
  };

  const handleAddTag = () => {
    const trimmed = inputTag.trim();
    if (trimmed && !selectedTags.includes(trimmed)) {
      onTagsChange([...selectedTags, trimmed]);
      setInputTag('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddTag();
    }
  };

  const selectableTags = availableTags
    .filter((tag) => !selectedTags.includes(tag))
    .map((tag) => ({ value: tag, label: `#${tag}` }));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center text-xs font-medium text-[color:var(--fg-muted)]">
        <TagIcon className="h-3.5 w-3.5 mr-1.5 text-indigo-400" />
        <span>标签</span>
      </div>

      <div className="space-y-2">
        <SelectMenu
          value=""
          options={selectableTags}
          placeholder={selectableTags.length > 0 ? '选择标签...' : '暂无可选标签'}
          ariaLabel="选择已有标签"
          onChange={handleTagPick}
        />

        <div className="flex min-w-0 w-full">
          <input
            type="text"
            value={inputTag}
            onChange={(e) => setInputTag(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="新增标签"
            className="if-input flex-1 min-w-0 h-10 px-3 text-sm rounded-r-none border-r-0"
          />
          <button
            type="button"
            onClick={handleAddTag}
            aria-label="添加标签"
            className="if-btn-primary h-10 px-3.5 rounded-l-none rounded-r-xl flex items-center shrink-0"
          >
            <PlusIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {selectedTags.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              <AnimatePresence initial={false}>
                {selectedTags.map((tag) => (
                  <motion.span
                    key={tag}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.14 }}
                    className="px-2.5 py-1 rounded-lg bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      aria-label={`移除标签 ${tag}`}
                      className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
                    >
                      <Cross1Icon className="h-3 w-3" />
                    </button>
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
