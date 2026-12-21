'use client';

import { useEffect, useRef, useState } from 'react';
import { decode } from 'blurhash';
import { Utensils } from 'lucide-react';

interface BlurHashImageProps {
  src: string;
  alt: string;
  blurhash?: string | null;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  onClick?: () => void;
}

export function BlurHashImage({
  src,
  alt,
  blurhash,
  className = '',
  imgClassName = 'object-cover',
  priority = false,
  onClick,
}: BlurHashImageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const loaded = loadedSrc === src;
  const failed = failedSrc === src;

  useEffect(() => {
    if (!blurhash || !canvasRef.current) return;
    try {
      const width = 32;
      const height = 32;
      const pixels = decode(blurhash, width, height);
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const imageData = ctx.createImageData(width, height);
      imageData.data.set(pixels);
      ctx.putImageData(imageData, 0, 0);
    } catch {
      // Ignore invalid blurhash strings gracefully
    }
  }, [blurhash]);

  return (
    <div
      className={`relative overflow-hidden bg-[#eae7e0] ${className}`}
      onClick={onClick}
    >
      {blurhash && !loaded && (
        <canvas
          ref={canvasRef}
          width={32}
          height={32}
          className="absolute inset-0 h-full w-full scale-105"
          aria-hidden="true"
        />
      )}

      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center bg-[#edeae3] text-neutral-400">
          <Utensils className="h-7 w-7 stroke-[1.6]" />
        </div>
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          className={`h-full w-full transition-opacity duration-300 ${imgClassName} ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
