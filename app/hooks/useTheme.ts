import { useState, useEffect, useCallback } from 'react';

export function useTheme() {
  // 默认暗色，与 html 初始 class 保持一致避免闪烁
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const savedTheme = localStorage.getItem('theme');
      const isDark = savedTheme ? savedTheme !== 'light' : true;
      setIsDarkMode(isDark);
      document.documentElement.classList.toggle('dark', isDark);
    } catch {
      // localStorage 不可用时维持默认暗色
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setIsDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('theme', next ? 'dark' : 'light');
      } catch (e) {
        console.warn('无法保存主题设置到 localStorage:', e);
      }
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  }, []);

  return { isDarkMode, toggleTheme, mounted };
}
