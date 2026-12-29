'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { extractImageIdFromUrl } from './utils/auth';
import { api } from './utils/request';
import { useAppContext } from './components/AppShell';
import { showToast } from './components/ToastContainer';
import UploadSection from './components/UploadSection';
import ImageSidebar from './components/ImageSidebar';
import { ImageIcon } from './components/ui/icons';
import type {
  UploadResponse,
  UploadResult,
  ConfigSettings,
  PendingUploadFile,
} from './types';

const DEFAULT_MAX_UPLOAD_COUNT = 10;

let fileSeq = 0;
const createPendingId = () => `file-${Date.now()}-${++fileSeq}`;

export default function Home() {
  const { isKeyVerified, setStatus, openApiKeyModal } = useAppContext();

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadResults, setUploadResults] = useState<UploadResult[]>([]);
  const [showResultSidebar, setShowResultSidebar] = useState(false);
  const [maxUploadCount, setMaxUploadCount] = useState(DEFAULT_MAX_UPLOAD_COUNT);
  const [fileDetails, setFileDetails] = useState<PendingUploadFile[]>([]);
  const [exceedsLimit, setExceedsLimit] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [expiryMinutes, setExpiryMinutes] = useState<number>(0);
  const progressResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileDetailsRef = useRef<PendingUploadFile[]>(fileDetails);

  useEffect(() => {
    fileDetailsRef.current = fileDetails;
  }, [fileDetails]);

  useEffect(() => {
    return () => {
      if (progressResetTimerRef.current) {
        clearTimeout(progressResetTimerRef.current);
      }
    };
  }, []);

  const fetchTags = useCallback(async () => {
    try {
      const response = await api.get<{ tags: string[] }>('/api/tags');
      if (Array.isArray(response?.tags)) {
        setAvailableTags(response.tags);
      }
    } catch (error) {
      console.error('获取标签失败:', error);
    }
  }, []);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const response = await api.request<ConfigSettings>('/api/config');
        if (response && typeof response.maxUploadCount === 'number' && response.maxUploadCount > 0) {
          setMaxUploadCount(response.maxUploadCount);
        }
      } catch (error) {
        console.error('Failed to fetch config:', error);
        setMaxUploadCount(DEFAULT_MAX_UPLOAD_COUNT);
      }
    };

    fetchConfig();
  }, []);

  useEffect(() => {
    fetchTags();
  }, [fetchTags, isKeyVerified]);

  const handleAddFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return;

      const current = fileDetailsRef.current;
      const existingKeys = new Set(
        current.map((item) => `${item.file.name}|${item.file.size}|${item.file.lastModified}`)
      );

      const additions: PendingUploadFile[] = [];
      let skippedDuplicate = 0;

      for (const file of incoming) {
        const key = `${file.name}|${file.size}|${file.lastModified}`;
        if (existingKeys.has(key)) {
          skippedDuplicate += 1;
          continue;
        }
        existingKeys.add(key);
        additions.push({ id: createPendingId(), file });
      }

      if (additions.length === 0) {
        if (skippedDuplicate > 0) {
          showToast('所选图片已在队列中', 'info');
        }
        return;
      }

      const combined = [...current, ...additions];
      const overLimit = combined.length > maxUploadCount;
      const next = overLimit ? combined.slice(0, maxUploadCount) : combined;

      fileDetailsRef.current = next;
      setFileDetails(next);
      setExceedsLimit(overLimit);

      if (overLimit) {
        showToast(`单次最多 ${maxUploadCount} 张`, 'info');
      }
    },
    [maxUploadCount]
  );

  const handleRemoveFile = useCallback((id: string) => {
    setFileDetails((prev) => {
      const next = prev.filter((item) => item.id !== id);
      fileDetailsRef.current = next;
      return next;
    });
    setExceedsLimit(false);
  }, []);

  const handleRemoveAllFiles = useCallback(() => {
    fileDetailsRef.current = [];
    setFileDetails([]);
    setExceedsLimit(false);
  }, []);

  const handleUpload = async () => {
    const queue = fileDetailsRef.current;
    if (queue.length === 0 || isUploading) return;

    if (!isKeyVerified) {
      openApiKeyModal();
      return;
    }

    if (progressResetTimerRef.current) {
      clearTimeout(progressResetTimerRef.current);
      progressResetTimerRef.current = null;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setStatus(null);

    try {
      const formData = new FormData();
      queue.forEach((item) => {
        formData.append('images[]', item.file);
      });
      formData.append('expiryMinutes', expiryMinutes.toString());
      if (selectedTags.length > 0) {
        formData.append('tags', selectedTags.join(','));
      }

      const result = await api.uploadWithProgress<UploadResponse>(
        '/api/upload',
        formData,
        (percent) => setUploadProgress(percent)
      );

      const rawResults = Array.isArray(result?.results) ? result.results : [];
      const resultsWithIds: UploadResult[] = rawResults.map((item, idx) => {
        const extractedId = extractImageIdFromUrl(item.urls?.original);
        return {
          ...item,
          id: extractedId || item.id || `upload-${Date.now()}-${idx}`,
          path: item.urls?.original || item.path || '',
        };
      });

      setUploadProgress(100);
      setUploadResults(resultsWithIds);

      const successCount = resultsWithIds.filter((r) => r.status === 'success').length;
      const errorCount = resultsWithIds.filter((r) => r.status === 'error').length;
      const totalCount = resultsWithIds.length;

      const summary = `上传完成：共 ${totalCount} 张，${successCount} 张成功，${errorCount} 张失败`;
      setStatus({
        type: errorCount === 0 ? 'success' : successCount === 0 ? 'error' : 'warning',
        message: summary,
      });
      showToast(
        errorCount === 0 ? `已上传 ${successCount} 张` : summary,
        errorCount === 0 ? 'success' : 'error'
      );

      handleRemoveAllFiles();
      if (resultsWithIds.length > 0) {
        setShowResultSidebar(true);
      }
      if (selectedTags.length > 0) {
        fetchTags();
      }
    } catch (error) {
      let errorMessage = '上传失败，请重试';
      if (error instanceof Error) {
        if (
          error.message.includes('超过最大上传数量') ||
          error.message.includes('maximum upload')
        ) {
          errorMessage = `上传失败：超过最大上传数量限制（${maxUploadCount} 张图片）`;
        } else {
          errorMessage = `上传失败：${error.message}`;
        }
      }
      setStatus({ type: 'error', message: errorMessage });
      showToast(errorMessage, 'error');
    } finally {
      setIsUploading(false);
      progressResetTimerRef.current = setTimeout(() => {
        setUploadProgress(0);
      }, 900);
    }
  };

  const handleDeleteImage = async (id: string) => {
    const image = uploadResults.find((img) => img.id === id);
    const fileId = extractImageIdFromUrl(image?.urls?.original) || id;

    const response = await api.post<{ success: boolean; message: string }>(
      '/api/delete-image',
      { id: fileId }
    );

    if (!response?.success) {
      const msg = response?.message || '删除失败，请重试';
      setStatus({ type: 'error', message: msg });
      showToast(msg, 'error');
      throw new Error(msg);
    }

    setUploadResults((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) {
        setShowResultSidebar(false);
      }
      return next;
    });

    const msg = response.message || '图片已删除';
    setStatus({ type: 'success', message: msg });
    showToast(msg, 'success');
  };

  return (
    <>
      <UploadSection
        files={fileDetails}
        onAddFiles={handleAddFiles}
        onRemoveFile={handleRemoveFile}
        onRemoveAll={handleRemoveAllFiles}
        onUpload={handleUpload}
        isUploading={isUploading}
        uploadProgress={uploadProgress}
        maxUploadCount={maxUploadCount}
        exceedsLimit={exceedsLimit}
        setExpiryMinutes={setExpiryMinutes}
        selectedTags={selectedTags}
        availableTags={availableTags}
        onTagsChange={setSelectedTags}
      />

      <AnimatePresence>
        {uploadResults.length > 0 && !showResultSidebar && (
          <motion.button
            key="fab-results"
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={() => setShowResultSidebar(true)}
            aria-label="查看上传结果"
            title="查看上传结果"
            className="if-btn-primary fixed bottom-6 right-6 px-4 py-2.5 z-20 flex items-center gap-2 text-xs"
          >
            <ImageIcon className="h-4 w-4" />
            <span className="tabular-nums">结果 {uploadResults.length}</span>
          </motion.button>
        )}
      </AnimatePresence>

      <ImageSidebar
        isOpen={showResultSidebar}
        results={uploadResults}
        onClose={() => setShowResultSidebar(false)}
        onDelete={handleDeleteImage}
      />
    </>
  );
}
