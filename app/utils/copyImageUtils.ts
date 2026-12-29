import { getFullUrl } from "./baseUrl";
import { copyToClipboard } from "./clipboard";
import { buildMarkdownLink } from "./imageUtils";
import type { ImageModalItem } from "../types";

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getFallbackOriginalUrl(image: ImageModalItem): string {
  return image.urls?.original || ("url" in image ? image.url : "");
}

/**
 * 构建HTML图片标签
 */
export const buildHtmlImgTag = (url: string, altText: string): string => {
  return `<img src="${escapeHtmlAttr(url)}" alt="${escapeHtmlAttr(altText)}" />`;
};

/**
 * 复制图片链接（原始格式）
 */
export const copyOriginalUrl = async (image: ImageModalItem): Promise<boolean> => {
  const url = getFullUrl(getFallbackOriginalUrl(image));
  if (!url) return false;
  return copyToClipboard(url);
};

/**
 * 复制图片链接（WebP格式）
 */
export const copyWebpUrl = async (image: ImageModalItem): Promise<boolean> => {
  const url = getFullUrl(image.urls?.webp || "");
  if (!url) return false;
  return copyToClipboard(url);
};

/**
 * 复制图片链接（AVIF格式）
 */
export const copyAvifUrl = async (image: ImageModalItem): Promise<boolean> => {
  const url = getFullUrl(image.urls?.avif || "");
  if (!url) return false;
  return copyToClipboard(url);
};

/**
 * 复制Markdown格式的图片链接
 */
export const copyMarkdownLink = async (image: ImageModalItem): Promise<boolean> => {
  const url = getFullUrl(image.urls?.webp || getFallbackOriginalUrl(image));
  if (!url) return false;
  return copyToClipboard(buildMarkdownLink(url, image.filename));
};

/**
 * 复制HTML格式的图片标签
 */
export const copyHtmlImgTag = async (image: ImageModalItem): Promise<boolean> => {
  const url = getFullUrl(image.urls?.webp || getFallbackOriginalUrl(image));
  if (!url) return false;
  return copyToClipboard(buildHtmlImgTag(url, image.filename));
};
