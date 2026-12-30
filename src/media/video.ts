import type { ImageAttachment, VisionRequest } from "../types.js";

export interface VideoAttachment {
  id: string;
  name: string;
  mimeType: "video/mp4" | "video/webm" | "video/quicktime" | "video/x-matroska";
  sizeBytes: number;
  durationSeconds?: number;
  source: string;
}

export interface VideoFrame {
  index: number;
  timestampSeconds: number;
  image: ImageAttachment;
}

export interface VideoFrameExtractor {
  /** Implement with a sandboxed decoder such as FFmpeg; enforce duration, size and frame-count limits. */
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
    prompt: [
      request.prompt ?? "Summarize the video by analyzing its sampled frames.",
      "Preserve frame timestamps and distinguish observed events from inferred motion.",
      ...frames.map((frame) => `Frame ${frame.index} at ${frame.timestampSeconds.toFixed(2)}s`)
    ].join("\\n"),
    locale: "zh-CN"
  };
}
