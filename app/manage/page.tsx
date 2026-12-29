'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Masonry from 'react-masonry-css';
import { api } from '../utils/request';
import { useAppContext } from '../components/AppShell';
import ImageFilters from '../components/ImageFilters';
import ImageCard from '../components/ImageCard';
import ImageModal from '../components/ImageModal';
import { showToast } from '../components/ToastContainer';
import { ImageIcon, Spinner } from '../components/ui/icons';
import type {
  ImageFile,
  ImageListResponse,
  ImageFilterState,
} from '../types';

const DEFAULT_FILTERS: ImageFilterState = {
  format: 'webp',
  orientation: 'all',
  tag: '',
};

export default function Manage() {
  const { isKeyVerified, isCheckingKey, setStatus } = useAppContext();

  const [images, setImages] = useState<ImageFile[]>([]);
  const [selectedImage, setSelectedImage] = useState<ImageFile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalImages, setTotalImages] = useState(0);
  const [filters, setFilters] = useState<ImageFilterState>(DEFAULT_FILTERS);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isFetchingMore, setIsFetchingMore] = useState(false);

  const observerRef = useRef<IntersectionObserver | null>(null);
  const requestIdRef = useRef(0);
  const filtersRef = useRef(filters);
  const pageRef = useRef(page);
  const hasMoreRef = useRef(hasMore);
  const isFetchingMoreRef = useRef(isFetchingMore);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);
  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);
  useEffect(() => {
    isFetchingMoreRef.current = isFetchingMore;
  }, [isFetchingMore]);

  useEffect(() => {
    return () => {
      observerRef.current?.disconnect();
    };
  }, []);

  const fetchImages = useCallback(
    async (targetFilters: ImageFilterState) => {
      const currentRequestId = ++requestIdRef.current;
      try {
        setIsLoading(true);
        setIsFetchingMore(false);
        setImages([]);
        setPage(1);
        setHasMore(true);

        const data = await api.get<ImageListResponse>('/api/images', {
          page: '1',
          limit: '24',
          format: targetFilters.format,
          orientation: targetFilters.orientation,
          tag: targetFilters.tag,
        });

        if (currentRequestId !== requestIdRef.current) return;

        const list = Array.isArray(data?.images) ? data.images : [];
        setImages(list);
        setPage(data.page || 1);
        setHasMore((data.page || 1) < (data.totalPages || 0));
        setTotalImages(typeof data.total === 'number' ? data.total : list.length);
        setStatus(null);
      } catch (error) {
        if (currentRequestId !== requestIdRef.current) return;
        console.error('加载图片列表失败:', error);
        setStatus({
          type: 'error',
          message:
            error instanceof Error
              ? `加载图片列表失败：${error.message}`
              : '加载图片列表失败',
        });
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [setStatus]
  );

  const loadMoreImages = useCallback(async () => {
    if (!hasMoreRef.current || isFetchingMoreRef.current) return;
    const currentRequestId = requestIdRef.current;

    try {
      isFetchingMoreRef.current = true;
      setIsFetchingMore(true);
      const nextPage = pageRef.current + 1;
      const currentFilters = filtersRef.current;

      const data = await api.get<ImageListResponse>('/api/images', {
        page: nextPage.toString(),
        limit: '24',
        format: currentFilters.format,
        orientation: currentFilters.orientation,
        tag: currentFilters.tag,
      });

      if (currentRequestId !== requestIdRef.current) return;

      const list = Array.isArray(data?.images) ? data.images : [];
      setImages((prev) => [...prev, ...list]);
      setPage(data.page || nextPage);
      setHasMore((data.page || nextPage) < (data.totalPages || 0));
      if (typeof data.total === 'number') {
        setTotalImages(data.total);
      }
    } catch (error) {
      if (currentRequestId !== requestIdRef.current) return;
      console.error('加载更多图片失败:', error);
      showToast('加载更多失败', 'error');
    } finally {
      if (currentRequestId === requestIdRef.current) {
        isFetchingMoreRef.current = false;
        setIsFetchingMore(false);
      }
    }
  }, []);

  const lastImageElementRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (observerRef.current) observerRef.current.disconnect();
      if (isLoading || isFetchingMore || !node) return;
      observerRef.current = new IntersectionObserver((entries) => {
        if (entries[0]?.isIntersecting && hasMoreRef.current) {
          loadMoreImages();
        }
      });
      observerRef.current.observe(node);
    },
    [isLoading, isFetchingMore, loadMoreImages]
  );

  const handleDelete = useCallback(async (id: string) => {
    const response = await api.post<{ success: boolean; message: string }>(
      '/api/delete-image',
      { id }
    );

    if (!response?.success) {
      const msg = response?.message || '删除失败，请重试';
      showToast(msg, 'error');
      throw new Error(msg);
    }

    setImages((prev) => prev.filter((img) => img.id !== id));
    setTotalImages((prev) => Math.max(0, prev - 1));
    showToast(response.message || '图片已删除', 'success');
  }, []);

  useEffect(() => {
    if (isCheckingKey) return;
    if (isKeyVerified) {
      fetchImages(filters);
    } else {
      setIsLoading(false);
    }
  }, [filters, isKeyVerified, isCheckingKey, fetchImages]);

  const handleFilterChange = useCallback(
    (format: string, orientation: string, tag: string) => {
      setFilters({ format, orientation, tag });
    },
    []
  );

  const handleOpenModal = useCallback((image: ImageFile) => {
    setSelectedImage(image);
    setIsModalOpen(true);
  }, []);

  const selectedIndex = useMemo(() => {
    if (!selectedImage) return -1;
    return images.findIndex((img) => img.id === selectedImage.id);
  }, [images, selectedImage]);

  const hasPrev = selectedIndex > 0;
  const hasNext = selectedIndex >= 0 && selectedIndex < images.length - 1;

  const handlePrev = useCallback(() => {
    if (selectedIndex > 0) {
      setSelectedImage(images[selectedIndex - 1]);
    }
  }, [selectedIndex, images]);

  const handleNext = useCallback(() => {
    if (selectedIndex >= 0 && selectedIndex < images.length - 1) {
      setSelectedImage(images[selectedIndex + 1]);
    }
  }, [selectedIndex, images]);

  const sentinelIndex = Math.max(0, images.length - 5);

  return (
    <>
      <ImageFilters
        value={filters}
        onFilterChange={handleFilterChange}
        totalCount={totalImages}
        showCount={isKeyVerified && !isLoading}
        isKeyVerified={isKeyVerified}
      />

      <div className="min-h-[60vh]">
        {isLoading || isCheckingKey ? (
          <div className="flex flex-col justify-center items-center h-72 gap-3 text-[color:var(--fg-muted)]">
            <Spinner className="h-8 w-8 text-indigo-400" />
            <span className="text-xs">加载中...</span>
          </div>
        ) : images.length > 0 ? (
          <>
            <Masonry
              breakpointCols={{
                default: 4,
                1280: 4,
                1024: 3,
                720: 2,
                500: 1,
              }}
              className="album-grid"
              columnClassName="album-grid_column"
            >
              {images.map((image, index) => (
                <div
                  key={image.id}
                  ref={index === sentinelIndex ? lastImageElementRef : null}
                >
                  <ImageCard
                    image={image}
                    onSelect={handleOpenModal}
                    onDelete={handleDelete}
                  />
                </div>
              ))}
            </Masonry>

            {isFetchingMore && (
              <div className="flex justify-center items-center py-8 gap-2 text-[color:var(--fg-muted)]">
                <Spinner className="h-5 w-5 text-indigo-400" />
                <span className="text-xs">加载更多...</span>
              </div>
            )}

            {!isFetchingMore && !hasMore && (
              <div className="text-center pt-8 pb-2 text-xs text-[color:var(--fg-subtle)] tabular-nums">
                已加载全部 {totalImages} 张
              </div>
            )}
          </>
        ) : (
          <div className="if-surface rounded-2xl flex flex-col items-center justify-center h-64 p-8 text-[color:var(--fg-muted)]">
            <ImageIcon className="w-10 h-10 mb-3 opacity-35" />
            <p className="text-sm">
              {isKeyVerified ? '没有符合条件的图片' : '验证 API Key 后查看图册'}
            </p>
          </div>
        )}
      </div>

      <ImageModal
        image={selectedImage}
        isOpen={isModalOpen}
        onClose={() => {
          setSelectedImage(null);
          setIsModalOpen(false);
        }}
        onDelete={handleDelete}
        onPrev={handlePrev}
        onNext={handleNext}
        hasPrev={hasPrev}
        hasNext={hasNext}
      />
    </>
  );
}
