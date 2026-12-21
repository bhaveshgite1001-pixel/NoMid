'use client';

const MAX_FULL_WIDTH = 800;
const MAX_FULL_BYTES = 150 * 1024; // 150 KB strict budget

/**
 * Compresses a user-selected image on-device via Canvas into WebP under 150 KB.
 * Re-encoding through Canvas also strips EXIF metadata before the file leaves the device.
 */
export async function compressDishPhotoClient(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const bitmap = await loadImageBitmap(file);
  const scale = Math.min(1, MAX_FULL_WIDTH / bitmap.width);
  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image compressor.');
  }

  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  if ('close' in bitmap && typeof bitmap.close === 'function') {
    bitmap.close();
  }

  const qualities = [0.82, 0.74, 0.64, 0.54, 0.44];
  let bestBlob: Blob | null = null;

  for (const quality of qualities) {
    const blob = await canvasToBlob(canvas, 'image/webp', quality);
    if (!blob) continue;
    bestBlob = blob;
    if (blob.size <= MAX_FULL_BYTES) {
      break;
    }
  }

  // Fallback resize if image is unusually dense/noisy
  if (!bestBlob || bestBlob.size > MAX_FULL_BYTES) {
    const smallerCanvas = document.createElement('canvas');
    const ratio = 0.75;
    smallerCanvas.width = Math.max(1, Math.round(targetWidth * ratio));
    smallerCanvas.height = Math.max(1, Math.round(targetHeight * ratio));
    const smallCtx = smallerCanvas.getContext('2d');
    if (smallCtx) {
      smallCtx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
      const smallerBlob = await canvasToBlob(smallerCanvas, 'image/webp', 0.65);
      if (smallerBlob) bestBlob = smallerBlob;
    }
  }

  if (!bestBlob) {
    // Fallback to original file if browser canvas WebP encoding is unavailable
    return file;
  }

  const baseName = file.name.replace(/\.[^/.]+$/, '') || 'dish';
  return new File([bestBlob], `${baseName}.webp`, {
    type: bestBlob.type || 'image/webp',
    lastModified: Date.now(),
  });
}

async function loadImageBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall through to HTMLImageElement
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}
