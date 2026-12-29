// 从环境变量获取后端地址，默认为相对路径
export const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

/**
 * 构建 API 请求的完整 URL
 */
export function buildApiUrl(
  endpoint: string,
  params?: Record<string, string>
): string {
  const base =
    BASE_URL || (typeof window !== "undefined" ? window.location.origin : "");
  const url = new URL(endpoint, base || "http://localhost");
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.append(key, value);
    }
  }
  return base ? url.toString() : `${url.pathname}${url.search}`;
}

/**
 * 为图片资源 URL 添加基础地址
 */
export function getFullUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }

  try {
    if (typeof window !== "undefined") {
      return new URL(url, BASE_URL || window.location.origin).toString();
    }
    return `${BASE_URL}${url.startsWith("/") ? url : `/${url}`}`;
  } catch (error) {
    console.error("URL格式错误:", error);
    return url;
  }
}
