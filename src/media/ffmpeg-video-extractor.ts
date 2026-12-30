import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { spawn } from "node:child_process";
import type { ImageAttachment } from "../types.js";
import type { VideoAttachment, VideoFrame, VideoFrameExtractor } from "./video.js";

export interface VideoPathResolver {
  /** Resolve a DSH-owned video attachment handle to a host-controlled local file path. */
  resolveVideoPath(video: VideoAttachment): Promise<string | undefined>;
}

export interface FfmpegVideoExtractorOptions {
  ffmpegPath?: string;
  maxFrameWidth?: number;
  maxFrameHeight?: number;
  maxOutputBytesPerFrame?: number;
  /** Injectable for tests and packaged deployments. */
  run?: (command: string, args: string[]) => Promise<void>;
}

function runProcess(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => { stderr = (stderr + chunk).slice(-4000); });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`FFMPEG_EXIT_${code}:${stderr}`)));
  });
}

/**
 * FFmpeg-backed keyframe sampler. FFmpeg must be installed separately and the
 * DSH host must provide a trusted attachment-ID-to-path resolver.
 */
export class FfmpegVideoFrameExtractor implements VideoFrameExtractor {
  private readonly ffmpegPath: string;
  private readonly run: (command: string, args: string[]) => Promise<void>;
  private readonly maxWidth: number;
  private readonly maxHeight: number;
  private readonly maxBytes: number;

  constructor(private readonly resolver: VideoPathResolver, options: FfmpegVideoExtractorOptions = {}) {
    this.ffmpegPath = options.ffmpegPath ?? "ffmpeg";
    this.run = options.run ?? runProcess;
    this.maxWidth = options.maxFrameWidth ?? 1280;
    this.maxHeight = options.maxFrameHeight ?? 1280;
    this.maxBytes = options.maxOutputBytesPerFrame ?? 8 * 1024 * 1024;
  }

  async extract(video: VideoAttachment, options: {
    maxFrames: number;
    samplingIntervalSeconds?: number;
    maxDurationSeconds: number;
  }): Promise<VideoFrame[]> {
    const maxFrames = Math.max(1, Math.min(120, Math.floor(options.maxFrames)));
    const durationLimit = Math.max(1, Math.min(3600, options.maxDurationSeconds));
    const duration = Math.min(video.durationSeconds ?? durationLimit, durationLimit);
    const path = await this.resolver.resolveVideoPath(video);
    if (!path) throw new Error(`DSH_VIDEO_ATTACHMENT_NOT_FOUND:${video.id}`);
    const dir = await mkdtemp(join(tmpdir(), "dsh-vision-"));
    const frames: VideoFrame[] = [];
    try {
      const interval = Math.max(options.samplingIntervalSeconds ?? 0, duration / maxFrames);
      const timestamps: number[] = [];
      for (let t = 0; t < duration && timestamps.length < maxFrames; t += interval) timestamps.push(t);
      if (timestamps.length === 0) timestamps.push(0);
      for (let index = 0; index < timestamps.length; index += 1) {
        const timestampSeconds = timestamps[index]!;
        const output = join(dir, `frame-${String(index).padStart(4, "0")}.png`);
        await this.run(this.ffmpegPath, [
          "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
          "-ss", timestampSeconds.toFixed(3), "-i", path,
          "-frames:v", "1", "-vf", `scale=${this.maxWidth}:${this.maxHeight}:force_original_aspect_ratio=decrease`,
          "-f", "image2", output
        ]);
        const bytes = await readFile(output);
        if (bytes.length === 0 || bytes.length > this.maxBytes) {
          throw new Error(`VIDEO_FRAME_SIZE_INVALID:${index}`);
        }
        const image: ImageAttachment = {
          id: `${video.id}:frame:${index}`,
          name: `${basename(video.name, extname(video.name))}-${index}.png`,
          mimeType: "image/png",
          sizeBytes: bytes.length,
          source: `ffmpeg:${video.id}:${index}`,
          dataUrl: `data:image/png;base64,${bytes.toString("base64")}`
        };
        frames.push({ index, timestampSeconds, image });
      }
      return frames;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
