'use client';

interface UploadProgressProps {
  progress: number;
}

export default function UploadProgress({ progress }: UploadProgressProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const isProcessing = clamped >= 100;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[color:var(--fg-muted)]">
          {isProcessing ? '上传完成，正在处理...' : '正在上传...'}
        </span>
        <span className="font-semibold tabular-nums text-[color:var(--accent-text)]">
          {clamped}%
        </span>
      </div>
      <div className="h-1.5 bg-[color:var(--surface-muted)] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-200 relative overflow-hidden ${
            isProcessing ? 'progress-shimmer' : ''
          }`}
          style={{
            width: `${clamped}%`,
            background: 'linear-gradient(90deg, var(--accent), var(--accent-end))',
          }}
        />
      </div>
    </div>
  );
}
