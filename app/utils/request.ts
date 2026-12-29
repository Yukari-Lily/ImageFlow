import { getApiKey } from "./auth";
import { buildApiUrl } from "./baseUrl";

interface RequestOptions extends RequestInit {
  params?: Record<string, string>;
}

async function parseErrorMessage(response: Response): Promise<string> {
  const fallback = `请求失败 (${response.status})`;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const error = await response.json().catch(() => null);
    if (error && typeof error.message === "string" && error.message.trim()) {
      return error.message;
    }
    if (error && typeof error.error === "string" && error.error.trim()) {
      return error.error;
    }
    return fallback;
  }
  const text = await response.text().catch(() => "");
  if (text && text.length < 160 && !text.trim().startsWith("<")) {
    return `${fallback}: ${text.trim()}`;
  }
  return fallback;
}

export async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const apiKey = getApiKey();
  const { params, ...restOptions } = options;

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(buildApiUrl(endpoint, params), {
    ...restOptions,
    headers,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await response.text().catch(() => "");
    if (!text.trim()) {
      return undefined as T;
    }
    throw new Error(`服务端返回了非 JSON 响应 (${response.status})`);
  }

  return response.json() as Promise<T>;
}

/**
 * 使用 XMLHttpRequest 上传 FormData，支持真实上传进度回调
 */
export function uploadWithProgress<T>(
  endpoint: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", buildApiUrl(endpoint), true);

    const apiKey = getApiKey();
    if (apiKey) {
      xhr.setRequestHeader("Authorization", `Bearer ${apiKey}`);
    }

    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      const contentType = xhr.getResponseHeader("content-type") || "";
      const isJson = contentType.includes("application/json");
      let parsed: unknown = null;

      if (isJson) {
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          parsed = null;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!isJson || parsed === null) {
          reject(new Error(`服务端返回了非 JSON 响应 (${xhr.status})`));
          return;
        }
        onProgress?.(100);
        resolve(parsed as T);
        return;
      }

      const errObj = parsed as { message?: string; error?: string } | null;
      const msg =
        (typeof errObj?.message === "string" && errObj.message.trim()) ||
        (typeof errObj?.error === "string" && errObj.error.trim()) ||
        `上传失败 (${xhr.status})`;
      reject(new Error(msg));
    };

    xhr.onerror = () => {
      reject(new Error("网络错误，请检查连接后重试"));
    };

    xhr.onabort = () => {
      reject(new Error("上传已取消"));
    };

    xhr.send(formData);
  });
}

// 封装常用请求方法
export const api = {
  request,
  uploadWithProgress,
  get: <T>(endpoint: string, params?: Record<string, string>) =>
    request<T>(endpoint, { method: "GET", params }),

  post: <T>(endpoint: string, data?: Record<string, unknown>) =>
    request<T>(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }),

  delete: <T>(endpoint: string) => request<T>(endpoint, { method: "DELETE" }),
};
