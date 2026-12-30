import type { ImageAttachment, ImageMime } from "../types.js";

export interface ImageValidationOptions {
  maxBytes?: number;
  maxPixels?: number;
  allowedMimeTypes?: readonly ImageMime[];
}

const DEFAULT_MIMES: readonly ImageMime[] = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp",
  "image/avif", "image/tiff", "image/heic"
];

export function validateImageAttachment(
  image: ImageAttachment,
  options: ImageValidationOptions = {}
): string[] {
  const errors: string[] = [];
  const maxBytes = options.maxBytes ?? 20 * 1024 * 1024;
  const maxPixels = options.maxPixels ?? 40_000_000;
  const allowed = options.allowedMimeTypes ?? DEFAULT_MIMES;

  if (!image.id || !image.source) errors.push("IMAGE_REFERENCE_MISSING");
  if (!allowed.includes(image.mimeType)) errors.push("IMAGE_MIME_UNSUPPORTED");
  if (!Number.isFinite(image.sizeBytes) || image.sizeBytes <= 0) {
    errors.push("IMAGE_SIZE_INVALID");
  } else if (image.sizeBytes > maxBytes) {
    errors.push("IMAGE_TOO_LARGE");
  }
  if (image.width !== undefined && image.height !== undefined) {
    if (image.width <= 0 || image.height <= 0) errors.push("IMAGE_DIMENSIONS_INVALID");
    else if (image.width * image.height > maxPixels) errors.push("IMAGE_PIXEL_LIMIT_EXCEEDED");
  }
  return errors;
}
