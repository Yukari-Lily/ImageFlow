import type { ImageModalItem } from '../types';
import { getFormatLabel, getOrientationLabel, formatFileSize } from '../utils/imageUtils';

interface ImageInfoProps {
  image: ImageModalItem;
}

export const ImageInfo = ({ image }: ImageInfoProps) => {
  const isImageFile = 'url' in image && 'size' in image;
  const format = (image.format || '').toLowerCase();
  const orientation = image.orientation || '';
  const size = isImageFile ? image.size : 0;
  const width = image.width;
  const height = image.height;
  const expiryTime = image.expiryTime;

  const infoItems = [
    { label: '格式', value: format ? getFormatLabel(format) : null },
    { label: '方向', value: orientation ? getOrientationLabel(orientation) : null },
    { label: '大小', value: isImageFile && size > 0 ? formatFileSize(size) : null },
    { label: '尺寸', value: width && height ? `${width} × ${height}` : null },
    {
      label: '过期时间',
      value: expiryTime ? new Date(expiryTime).toLocaleString() : null,
    },
  ].filter((item) => Boolean(item.value));

  return (
    <div className="space-y-3">
      {infoItems.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
          {infoItems.map((item) => (
            <div key={item.label} className={item.label === '过期时间' ? 'col-span-2' : ''}>
              <dt className="text-[10px] text-[color:var(--fg-subtle)]">{item.label}</dt>
              <dd className="text-[color:var(--fg)] font-medium mt-0.5 tabular-nums truncate">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {Array.isArray(image.tags) && image.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {image.tags.map((tag) => (
            <span
              key={tag}
              className="text-[11px] px-2.5 py-0.5 rounded-full bg-[color:var(--accent-soft)] text-[color:var(--accent-text)]"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
