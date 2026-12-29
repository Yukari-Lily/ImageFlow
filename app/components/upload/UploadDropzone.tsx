'use client';

import { useRef, useState } from 'react';
import { UploadIcon } from '../ui/icons';

interface UploadDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  maxUploadCount: number;
  disabled?: boolean;
  compact?: boolean;
}

export default function UploadDropzone({
  onFilesSelected,
  maxUploadCount,
  disabled = false,
  compact = false,
}: UploadDropzoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const openPicker = () => {
    if (!disabled) {
      fileInputRef.current?.click();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onFilesSelected(Array.from(files));
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label="选择或拖入图片上传"
      onClick={openPicker}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPicker();
        }
      }}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      className={`if-dropzone group relative flex flex-col items-center justify-center text-center select-none ${
        compact ? 'py-8 px-6' : 'flex-1 min-h-[260px] py-14 px-6'
      } ${isDragging ? 'active' : ''} ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <div className="mb-4 w-14 h-14 rounded-2xl bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] flex items-center justify-center transition-transform duration-200 group-hover:scale-105 group-hover:-translate-y-0.5">
        <UploadIcon className="h-6 w-6" />
      </div>

      <p className="text-[15px] font-semibold text-[color:var(--fg)] mb-1.5">
        {isDragging ? '松开添加图片' : '拖入图片，或点击选择'}
      </p>

      <p className="text-xs text-[color:var(--fg-muted)] flex items-center justify-center flex-wrap gap-1.5">
        <span>支持</span>
        <kbd className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-[color:var(--line-strong)] bg-[color:var(--surface-muted)] text-[color:var(--fg)]">
          Ctrl
        </kbd>
        <span>+</span>
        <kbd className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-[color:var(--line-strong)] bg-[color:var(--surface-muted)] text-[color:var(--fg)]">
          V
        </kbd>
        <span>粘贴</span>
        <span className="opacity-45">·</span>
        <span>单次最多 {maxUploadCount} 张</span>
      </p>

      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        multiple
        disabled={disabled}
        onChange={handleFileSelect}
      />
    </div>
  );
}
