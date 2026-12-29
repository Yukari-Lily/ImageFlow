'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDownIcon } from './icons';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectMenuProps {
  value: string;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  onChange: (value: string) => void;
  className?: string;
  compact?: boolean;
}

export function SelectMenu({
  value,
  options,
  placeholder = '请选择',
  ariaLabel,
  onChange,
  className = '',
  compact = false,
}: SelectMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const selected = options.find((opt) => opt.value === value);
  const displayText = selected ? selected.label : placeholder;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`if-input w-full h-10 ${compact ? 'px-2.5' : 'px-3'} text-sm flex items-center justify-between gap-2 cursor-pointer text-left ${
          isOpen ? 'border-indigo-400' : ''
        }`}
      >
        <span
          className={`truncate ${
            selected ? 'text-[color:var(--fg)]' : 'text-[color:var(--fg-subtle)]'
          }`}
        >
          {displayText}
        </span>
        <ChevronDownIcon
          className={`h-4 w-4 shrink-0 text-[color:var(--fg-subtle)] transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.13 }}
            className="if-panel absolute left-0 right-0 top-full mt-1.5 rounded-xl shadow-2xl z-40 p-1 max-h-72 overflow-y-auto thin-scrollbar overscroll-contain"
          >
            {options.length === 0 ? (
              <li className="px-3 py-2 text-xs text-[color:var(--fg-subtle)] text-center">
                暂无选项
              </li>
            ) : (
              options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 rounded-lg text-sm transition-colors ${
                        isSelected
                          ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] font-medium'
                          : 'text-[color:var(--fg)] hover:bg-[color:var(--hover-bg)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  </li>
                );
              })
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
