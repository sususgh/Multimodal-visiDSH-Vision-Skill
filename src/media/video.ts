import type { ImageAttachment, VisionRequest } from "../types.js";

export type VideoMime =
  | "video/mp4"
  | "video/webm"
  | "video/quicktime"
  | "video/x-matroska"
  | "video/mpeg"
  | "video/ogg"
  | "video/x-msvideo"
  | "video/3gpp"
  | "video/x-m4v";

export interface VideoAttachment {
  id: string;
  name: string;
  mimeType: VideoMime;
  sizeBytes: number;
  durationSeconds?: number;
  /** DSH attachment handle, not a path or arbitrary URL. */
  source: string;
}

export interface VideoFrame {
  index: number;
  timestampSeconds: number;
  image: ImageAttachment;
}

export interface VideoFrameExtractor {
  /** Implement with a sandboxed decoder; enforce duration, resolution, size and frame-count limits. */
  extract(video: VideoAttachment, options: {
    maxFrames: number;
    samplingIntervalSeconds?: number;
    maxDurationSeconds: number;
  }): Promise<VideoFrame[]>;
}

export interface VideoAnalysisRequest {
  requestId: string;
  video: VideoAttachment;
  prompt?: string;
  maxFrames?: number;
}

export function toVideoFrameVisionRequest(
  request: VideoAnalysisRequest,
  frames: VideoFrame[]
): VisionRequest {
  return {
    requestId: request.requestId,
    task: "video-frames",
    images: frames.map((frame) => frame.image),
    sourceAttachmentIds: [request.video.id],
    mediaKind: "video",
    frameTimestampsSeconds: frames.map((frame) => frame.timestampSeconds),
    prompt: [
      request.prompt ?? "Summarize the video by analyzing its sampled frames.",
      "Preserve frame timestamps and distinguish observed events from inferred motion.",
      ...frames.map((frame) => `Frame ${frame.index} at ${frame.timestampSeconds.toFixed(2)}s`)
    ].join("\n"),
    locale: "zh-CN"
  };
}
