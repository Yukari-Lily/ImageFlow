'use client';

import { useState, useEffect, useRef, ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onClick: (e: React.MouseEvent) => void;
  danger?: boolean;
  disabled?: boolean;
}

export interface ContextMenuGroup {
  id: string;
  items: ContextMenuItem[];
}

interface ContextMenuProps {
  items: ContextMenuGroup[];
  isOpen: boolean;
  x: number;
  y: number;
  onClose: () => void;
}

export default function ContextMenu({
  items,
  isOpen,
  x,
  y,
  onClose,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x, y });

  useEffect(() => {
    if (!isOpen) return;
    const rect = menuRef.current?.getBoundingClientRect();
    if (!rect) {
      setPosition({ x, y });
      return;
    }

    const margin = 10;
    const adjustedX = Math.max(
      margin,
      Math.min(x, window.innerWidth - rect.width - margin)
    );
    const adjustedY = Math.max(
      margin,
      Math.min(y, window.innerHeight - rect.height - margin)
    );
    setPosition({ x: adjustedX, y: adjustedY });
  }, [isOpen, x, y]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50" style={{ pointerEvents: 'none' }}>
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            style={{
              position: 'absolute',
              left: position.x,
              top: position.y,
              pointerEvents: 'auto',
            }}
            className="if-panel shadow-2xl rounded-xl overflow-hidden min-w-48 p-1.5"
          >
            {items.map((group, groupIndex) => (
              <div key={group.id}>
                {groupIndex > 0 && (
                  <div className="border-t border-[color:var(--line)] my-1" />
                )}
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => {
                      item.onClick(e);
                      onClose();
                    }}
                    disabled={item.disabled}
                    className={`flex items-center w-full px-3 py-1.5 rounded-lg text-xs font-medium ${
                      item.danger
                        ? 'text-rose-500 hover:bg-rose-500/10'
                        : 'text-[color:var(--fg)] hover:bg-[color:var(--hover-bg)]'
                    } ${
                      item.disabled ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'
                    } transition-colors`}
                  >
                    {item.icon && <span className="mr-2 opacity-75">{item.icon}</span>}
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
