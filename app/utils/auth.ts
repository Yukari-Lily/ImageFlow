import { buildApiUrl } from "./baseUrl";

const API_KEY_KEY = "imageflow_api_key";

export const getApiKey = (): string | null => {
  if (typeof window !== "undefined") {
    return localStorage.getItem(API_KEY_KEY);
  }
  return null;
};

export const setApiKey = (apiKey: string): void => {
  if (typeof window !== "undefined") {
    localStorage.setItem(API_KEY_KEY, apiKey.trim());
  }
};

export const removeApiKey = (): void => {
  if (typeof window !== "undefined") {
    localStorage.removeItem(API_KEY_KEY);
  }
};

/**
 * 校验 API Key：
 * - 返回 true: Key 有效
 * - 返回 false: 服务端明确拒绝（401 / 403 或 valid === false）
 * - 抛出 Error: 网络异常、5xx 或非 JSON 响应（避免误报 Key 无效）
 */
export const validateApiKey = async (apiKey: string): Promise<boolean> => {
  const trimmed = apiKey.trim();
  if (!trimmed) return false;

  const response = await fetch(buildApiUrl("/api/validate-api-key"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${trimmed}`,
    },
  });

  if (response.status === 401 || response.status === 403) {
    return false;
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `API Key 验证服务异常 (${response.status})${errorText ? `: ${errorText.slice(0, 120)}` : ""}`
    );
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error("API Key 验证服务返回了非 JSON 响应");
  }

  const data = await response.json();
  return data.valid === true;
};

/**
 * 从图片 URL 中提取后端用于删除的 fileId
 */
export function extractImageIdFromUrl(url?: string): string | null {
  if (!url) return null;
  const cleanUrl = url.split(/[?#]/)[0];
  const parts = cleanUrl.split("/");
  const filename = parts[parts.length - 1];
  if (!filename) return null;
  const lastDot = filename.lastIndexOf(".");
  return lastDot > 0 ? filename.substring(0, lastDot) : filename;
}
