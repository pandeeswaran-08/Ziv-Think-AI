import { useState } from 'react';
import { CLOUD_LOGO_URL, ZIV_LOGO_URL } from '../data/seedData';

interface BrandLogoProps {
  className?: string;
  alt?: string;
}

export function BrandLogo({ className = 'w-9 h-9 rounded-full', alt = 'Ziv Think' }: BrandLogoProps) {
  const [src, setSrc] = useState(CLOUD_LOGO_URL);

  return (
    <img
      src={src}
      alt={alt}
      onError={() => {
        if (src !== ZIV_LOGO_URL) setSrc(ZIV_LOGO_URL);
      }}
      className={`object-cover bg-white shrink-0 ${className}`}
    />
  );
}
