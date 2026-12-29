export interface BackgroundConfig {
  /** 桌面端背景图片 URL（例如 "/static/bg.webp" 或外链）；留空则使用默认轻盈氛围底色 */
  url: string;
  /** 移动端/竖屏背景图片 URL（可选，留空时复用 url） */
  mobileUrl: string;
  /** 背景模糊半径（px），建议 0 ~ 12 */
  blur: number;
  /** 背景暗色遮罩透明度（0 ~ 0.8），亮图可调到 0.15 ~ 0.35 增强可读性 */
  dim: number;
  /** 背景亮度百分比（60 ~ 120） */
  brightness: number;
}

/**
 * 在这里写死自定义背景配置；修改后重新构建即可生效。
 */
export const backgroundConfig: BackgroundConfig = {
  url: '',
  mobileUrl: '',
  blur: 0,
  dim: 0.12,
  brightness: 100,
};
