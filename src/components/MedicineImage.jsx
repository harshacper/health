'use client';

import { useState } from 'react';
import { ImageOff } from 'lucide-react';

export default function MedicineImage({ src, alt, className = '', fit = 'cover', placeholder = 'Product photo unavailable' }) {
  const [failedSource, setFailedSource] = useState(null);
  return (
    <div className={`relative h-full w-full bg-neutral-100 ${className}`}>
      {src && failedSource !== src ? (
        <>
          <img
            src={src}
            alt={alt}
            loading="lazy"
            onError={() => setFailedSource(src)}
            className={`h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`}
          />
          {src.startsWith('data:image/svg+xml') && (
            <span className="absolute bottom-2 left-2 rounded bg-black px-2 py-0.5 text-xs text-white">
              Illustration
            </span>
          )}
        </>
      ) : (
        <div className="flex h-full min-h-20 items-center justify-center gap-2 p-4 text-center text-sm text-neutral-600">
          <ImageOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          {placeholder}
        </div>
      )}
    </div>
  );
}
