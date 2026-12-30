import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

export default function ProductThumbnail({ src, alt = 'Product', size = 40 }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className="product-thumb-fallback"
        style={{ width: size, height: size }}
        aria-label={alt}
      >
        <Package size={Math.max(14, Math.round(size * 0.45))} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="product-thumb"
      style={{ width: size, height: size }}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
