import { backgroundConfig } from '../config/background';

export default function BackgroundLayer() {
  const { url, mobileUrl, blur, dim, brightness } = backgroundConfig;
  const hasBg = Boolean(url.trim());
  const resolvedMobile = (mobileUrl || url).trim();

  const imgStyle: React.CSSProperties = {
    filter: `blur(${blur}px) brightness(${brightness}%)`,
    transform: blur > 0 ? 'scale(1.05)' : undefined,
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="if-bg absolute inset-0" />

      {hasBg && (
        <>
          <img
            src={url}
            alt=""
            className="absolute inset-0 hidden h-full w-full object-cover object-center [@media(orientation:landscape)]:block"
            style={imgStyle}
          />
          <img
            src={resolvedMobile}
            alt=""
            className="absolute inset-0 block h-full w-full object-cover object-center [@media(orientation:landscape)]:hidden"
            style={imgStyle}
          />
          {dim > 0 && (
            <div
              className="absolute inset-0"
              style={{ backgroundColor: `rgba(14, 16, 28, ${Math.min(0.8, Math.max(0, dim))})` }}
            />
          )}
        </>
      )}
    </div>
  );
}
