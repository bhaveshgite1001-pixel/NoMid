'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { BlurHashImage } from '@/components/ui/BlurHashImage';

interface FullscreenPhotoProps {
  src: string;
  alt: string;
  blurhash?: string | null;
  onClose: () => void;
}

export function FullscreenPhoto({ src, alt, blurhash, onClose }: FullscreenPhotoProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/92 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close photo"
        className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition hover:bg-white/25 safe-top"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        className="max-h-[85dvh] w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <BlurHashImage
          src={src}
          alt={alt}
          blurhash={blurhash}
          priority
          className="aspect-square w-full bg-neutral-900"
          imgClassName="object-contain"
        />
      </div>
    </div>
  );
}
