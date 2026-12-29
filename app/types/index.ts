// 图片相关类型
export interface ImageUrlsMap {
  original: string;
  webp: string;
  avif?: string;
}

export interface ImageFile {
  id: string;
  filename: string;
  url: string;
  format: string;
  orientation: string;
  size: number;
  path: string;
  storageType: string;
  tags?: string[];
  width?: number;
  height?: number;
  expiryTime?: string;
  urls?: ImageUrlsMap;
}

export interface ImageListResponse {
  images: ImageFile[];
  page: number;
  totalPages: number;
  total: number;
}

export interface ImageFilterState {
  format: string;
  orientation: string;
  tag: string;
}

// 待上传文件项
export interface PendingUploadFile {
  id: string;
  file: File;
}

// 组件 Props 类型
export interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (apiKey: string) => void;
}

export interface ImageFiltersProps {
  value: ImageFilterState;
  onFilterChange: (format: string, orientation: string, tag: string) => void;
}

// 上传结果类型定义
export interface UploadResult {
  filename: string;
  status: "success" | "error";
  message?: string;
  format?: string;
  orientation?: string;
  expiryTime?: string;
  tags?: string[];
  width?: number;
  height?: number;
  urls?: ImageUrlsMap;
  id?: string;
  path?: string;
}

export interface UploadResponse {
  results: UploadResult[];
}

export type ImageModalItem = ImageFile | (UploadResult & { status: "success" });

// 状态消息类型
export interface StatusMessage {
  type: "success" | "error" | "warning" | "info";
  message: string;
}

// 配置类型
export interface ConfigSettings {
  maxUploadCount: number;
  imageQuality: number;
  compressionEffort?: number;
  forceLossless?: boolean;
}
