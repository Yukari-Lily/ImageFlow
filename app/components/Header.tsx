'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useTheme } from '../hooks/useTheme';
import { usePathname } from 'next/navigation';
import {
  HamburgerMenuIcon,
  UploadIcon,
  LockClosedIcon,
  SunIcon,
  MoonIcon,
} from './ui/icons';

interface HeaderProps {
  onApiKeyClick: () => void;
  title?: string;
  isKeyVerified?: boolean;
}

export default function Header({
  onApiKeyClick,
  title,
  isKeyVerified = false,
}: HeaderProps) {
  const { isDarkMode, toggleTheme, mounted } = useTheme();
  const pathname = usePathname();
  const isManage = pathname === '/manage' || pathname?.startsWith('/manage/');

  return (
    <header className="flex items-center justify-between gap-4 mb-7 sm:mb-8">
      {/* 左：沿用原版自由小车图标 + 蓝紫渐变字标 */}
      <Link
        href="/"
        className="flex items-center gap-3 sm:gap-3.5 min-w-0 group shrink-0"
        title="返回首页"
      >
        <span className="w-10 h-10 sm:w-[44px] sm:h-[44px] shrink-0 flex items-center justify-center">
          <Image
            src="/static/icon.png"
            alt="ImageFlow"
            width={44}
            height={44}
            className="w-full h-full object-contain -rotate-6 group-hover:rotate-0 transition-transform duration-300"
            priority
          />
        </span>
        <span className="if-wordmark font-semibold text-[22px] sm:text-[26px] tracking-[0.01em] whitespace-nowrap">
          {title || 'ImageFlow'}
        </span>
      </Link>

      {/* 右：原版圆角方钮组 */}
      <nav className="flex items-center gap-2 shrink-0">
        {isManage ? (
          <Link
            href="/"
            className="if-nav-btn"
            aria-label="前往上传"
            title="前往上传"
          >
            <UploadIcon className="h-[17px] w-[17px]" />
            <span className="hidden sm:inline">上传</span>
          </Link>
        ) : (
          <Link
            href="/manage"
            className="if-nav-btn"
            aria-label="前往图册"
            title="前往图册"
          >
            <HamburgerMenuIcon className="h-[17px] w-[17px]" />
            <span className="hidden sm:inline">图册</span>
          </Link>
        )}

        <button
          type="button"
          onClick={onApiKeyClick}
          className="if-icon-btn"
          aria-label={isKeyVerified ? '管理 API 密钥（已验证）' : '设置 API 密钥'}
          title={isKeyVerified ? 'API 密钥已验证' : '验证 API 密钥'}
        >
          <LockClosedIcon className="h-[18px] w-[18px]" />
          {isKeyVerified && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[color:var(--bg)]" />
          )}
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="if-icon-btn"
          aria-label={mounted && isDarkMode ? '切换到亮色' : '切换到暗色'}
          title={mounted && isDarkMode ? '亮色' : '暗色'}
        >
          {mounted && isDarkMode ? (
            <SunIcon className="h-[18px] w-[18px] text-amber-400" />
          ) : (
            <MoonIcon className="h-[18px] w-[18px]" />
          )}
        </button>
      </nav>
    </header>
  );
}
