import { readFile, stat } from "node:fs/promises";
import type { ImageAttachment, ImageMime } from "../types.js";
import type { VisionAttachmentResolver } from "../pipeline/vision-pipeline.js";
import type { DshMessageBridge } from "./message.js";

/**
 * Concrete Node adapter for DSH's attachment service.
 * The host supplies a trusted resolver (for example attachments.imageHostPath);
 * this module never turns a user-provided URL or path into a filesystem read.
 */
export interface DshImageAttachmentRef {
  attachmentId: string;
  mediaType: ImageMime;
  bytes: number;
  width: number;
  height: number;
  name?: string;
}

export interface DshAttachmentHost {
  /** Mirrors the DSH attachment service's imageHostPath(ref) contract. */
  imagePath(ref: DshImageAttachmentRef): Promise<string | undefined> | string | undefined;
  maxImageBytes?: number;
}

const MIME_BY_EXTENSION: Record<string, ImageMime> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".heic": "image/heic"
};

/** Resolve an existing DSH attachment ID into an in-memory data URL for the vision provider. */
export class NodeDshAttachmentResolver implements VisionAttachmentResolver {
  constructor(private readonly host: DshAttachmentHost) {}

  async resolveImage(image: ImageAttachment): Promise<ImageAttachment> {
    // Video keyframes are already materialized as in-memory PNG data URLs by FFmpeg.
    if (image.dataUrl) return image;
    if (!image.width || !image.height) throw new Error(`DSH_ATTACHMENT_DIMENSIONS_MISSING:${image.id}`);
    const path = await this.host.imagePath({
      attachmentId: image.id,
      mediaType: image.mimeType,
      bytes: image.sizeBytes,
      width: image.width,
      height: image.height,
      name: image.name
    });
    if (!path) throw new Error(`DSH_ATTACHMENT_NOT_FOUND:${image.id}`);
    const info = await stat(path);
    if (!info.isFile() || info.size !== image.sizeBytes) throw new Error(`DSH_ATTACHMENT_NOT_READABLE:${image.id}`);
    if (this.host.maxImageBytes !== undefined && info.size > this.host.maxImageBytes) {
      throw new Error(`DSH_ATTACHMENT_TOO_LARGE:${image.id}`);
    }
    const bytes = await readFile(path);
    const mimeType = image.mimeType || MIME_BY_EXTENSION[path.slice(path.lastIndexOf("." )).toLowerCase()];
    if (!mimeType || !mimeType.startsWith("image/")) throw new Error(`DSH_ATTACHMENT_MIME_UNKNOWN:${image.id}`);
    return {
      ...image,
      sizeBytes: bytes.byteLength,
      dataUrl: `data:${mimeType};base64,${bytes.toString("base64")}`
    };
  }
}

/** Adapter over the host's existing conversation/session publisher; no second chat API is created. */
export class CallbackDshMessageBridge implements DshMessageBridge {
  constructor(
    private readonly publish: (message: Parameters<DshMessageBridge["publishVisionResult"]>[0]) => Promise<void>
  ) {}

  publishVisionResult(message: Parameters<DshMessageBridge["publishVisionResult"]>[0]): Promise<void> {
    return this.publish(message);
  }
}
