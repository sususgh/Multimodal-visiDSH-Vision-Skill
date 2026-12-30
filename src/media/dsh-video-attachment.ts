import { stat } from "node:fs/promises";
import type { VideoAttachment, VideoMime } from "./video.js";

export interface DshFileAttachmentRef {
  attachmentId: string;
  name: string;
  bytes: number;
}

export interface DshFileAttachmentHost {
  /** The DSH attachment service resolves only durable refs; never pass user paths or URLs here. */
  fileHostPath(ref: DshFileAttachmentRef): string | undefined;
}

const VIDEO_MIME_BY_EXTENSION: Readonly<Record<string, VideoMime>> = {
  ".mp4": "video/mp4",
  ".m4v": "video/x-m4v",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".mpeg": "video/mpeg",
  ".mpg": "video/mpeg",
  ".ogv": "video/ogg",
  ".avi": "video/x-msvideo",
  ".3gp": "video/3gpp",
};

export function toDshVideoAttachment(ref: DshFileAttachmentRef): VideoAttachment {
  const extension = ref.name.slice(ref.name.lastIndexOf(".")).toLowerCase();
  const mimeType = VIDEO_MIME_BY_EXTENSION[extension];
  if (!mimeType) throw new Error("DSH_VIDEO_TYPE_UNSUPPORTED:" + ref.name);
  if (!ref.attachmentId.startsWith("sha256:") || !Number.isSafeInteger(ref.bytes) || ref.bytes <= 0) {
    throw new Error("DSH_VIDEO_ATTACHMENT_REF_INVALID");
  }
  return {
    id: ref.attachmentId,
    name: ref.name,
    mimeType,
    sizeBytes: ref.bytes,
    source: "dsh-file-attachment",
  };
}

/** Resolves only DSH-issued file refs to trusted host paths for the isolated FFmpeg worker. */
export class DshVideoPathResolver {
  constructor(
    private readonly host: DshFileAttachmentHost,
    private readonly maxVideoBytes = 2 * 1024 * 1024 * 1024,
  ) {}

  async resolveVideoPath(video: VideoAttachment): Promise<string | undefined> {
    if (video.sizeBytes <= 0 || video.sizeBytes > this.maxVideoBytes) {
      throw new Error("DSH_VIDEO_ATTACHMENT_SIZE_INVALID:" + video.id);
    }
    const path = this.host.fileHostPath({
      attachmentId: video.id,
      name: video.name,
      bytes: video.sizeBytes,
    });
    if (!path) return undefined;
    const info = await stat(path);
    if (!info.isFile() || info.size !== video.sizeBytes) {
      throw new Error("DSH_VIDEO_ATTACHMENT_NOT_READABLE:" + video.id);
    }
    return path;
  }
}
