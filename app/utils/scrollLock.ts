let lockCount = 0;

function handleWheelOrTouch(e: WheelEvent | TouchEvent) {
  const target = e.target as HTMLElement | null;
  const scrollable = target?.closest?.('[data-scroll-allow="true"]') as HTMLElement | null;

  if (!scrollable) {
    e.preventDefault();
    return;
  }

  // 允许内部可滚动区域在未到边界时正常滚动，到边界后阻止继续穿透
  if (e instanceof WheelEvent) {
    const canScroll = scrollable.scrollHeight > scrollable.clientHeight;
    if (!canScroll) {
      e.preventDefault();
      return;
    }
    const atTop = scrollable.scrollTop <= 0 && e.deltaY < 0;
    const atBottom =
      scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1 &&
      e.deltaY > 0;
    if (atTop || atBottom) {
      e.preventDefault();
    }
  }
}

/**
 * 引用计数式全局滚动锁：
 * 1. 同时锁定 <html> 与 <body> 的 overflowY
 * 2. 拦截非 [data-scroll-allow="true"] 区域的 wheel/touchmove 穿透滚动（兼容所有内核）
 */
export function lockBodyScroll(): () => void {
  if (typeof document === 'undefined') return () => {};
  lockCount += 1;
  if (lockCount === 1) {
    document.documentElement.style.overflowY = 'hidden';
    document.body.style.overflowY = 'hidden';
    window.addEventListener('wheel', handleWheelOrTouch, { passive: false });
    window.addEventListener('touchmove', handleWheelOrTouch, { passive: false });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      document.documentElement.style.overflowY = '';
      document.body.style.overflowY = '';
      window.removeEventListener('wheel', handleWheelOrTouch);
      window.removeEventListener('touchmove', handleWheelOrTouch);
    }
  };
}
