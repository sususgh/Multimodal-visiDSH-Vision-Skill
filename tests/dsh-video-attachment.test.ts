import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DshVideoPathResolver, toDshVideoAttachment } from "../src/media/dsh-video-attachment.js";
import { FfmpegVideoFrameExtractor } from "../src/media/ffmpeg-video-extractor.js";
import { createDshVisionPipeline } from "../src/dsh-bridge/create-dsh-vision-pipeline.js";
import type { VisionRouter } from "../src/vision-router/router.js";

test("DSH file attachment refs become video attachments and resolve only through fileHostPath", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dsh-video-ref-test-"));
  try {
    const file = join(dir, "clip.mp4");
    const bytes = Buffer.from([1, 2, 3, 4, 5]);
    await writeFile(file, bytes);
    const ref = {
      attachmentId: "sha256:" + "d".repeat(64),
      name: "clip.mp4",
      bytes: bytes.length,
    };
    const video = toDshVideoAttachment(ref);
    assert.equal(video.id, ref.attachmentId);
    assert.equal(video.mimeType, "video/mp4");
    let received: unknown;
    const resolver = new DshVideoPathResolver({
      fileHostPath: (value) => {
        received = value;
        return file;
      },
    });
    assert.equal(await resolver.resolveVideoPath(video), file);
    assert.deepEqual(received, ref);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("DSH video resolver rejects missing, mismatched and unsupported refs", async () => {
  assert.throws(() => toDshVideoAttachment({
    attachmentId: "sha256:" + "e".repeat(64), name: "notes.pdf", bytes: 10,
  }), /DSH_VIDEO_TYPE_UNSUPPORTED/);
  const video = toDshVideoAttachment({
    attachmentId: "sha256:" + "f".repeat(64), name: "clip.webm", bytes: 10,
  });
  const missing = new DshVideoPathResolver({ fileHostPath: () => undefined });
  assert.equal(await missing.resolveVideoPath(video), undefined);
  const mismatch = new DshVideoPathResolver({ fileHostPath: () => "/not-used" });
  await assert.rejects(() => mismatch.resolveVideoPath(video), /ENOENT/);
});

test("FFmpeg extractor probes real duration when DSH file refs do not include it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dsh-video-probe-test-"));
  try {
    const videoPath = join(dir, "clip.mp4");
    await writeFile(videoPath, Buffer.from([1, 2, 3]));
    const extractor = new FfmpegVideoFrameExtractor(
      { resolveVideoPath: async () => videoPath },
      {
        ffprobePath: "ffprobe-test",
        probeDuration: async (command, args) => {
          assert.equal(command, "ffprobe-test");
          assert.ok(args.includes("format=duration"));
          assert.equal(args[args.length - 1], videoPath);
          return 6;
        },
        run: async (_command, args) => {
          await writeFile(args[args.length - 1]!, Buffer.from([137, 80, 78, 71]));
        },
      },
    );
    const frames = await extractor.extract({
      id: "sha256:" + "f".repeat(64),
      name: "clip.mp4",
      mimeType: "video/mp4",
      sizeBytes: 3,
      source: "dsh-file-attachment",
    }, { maxFrames: 3, maxDurationSeconds: 30 });
    assert.deepEqual(frames.map((frame) => frame.timestampSeconds), [0, 2, 4]);
    assert.equal(frames.length, 3);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("DSH pipeline factory wires fileHostPath, FFprobe, FFmpeg and the existing message bridge", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dsh-video-pipeline-test-"));
  try {
    const videoPath = join(dir, "clip.mp4");
    await writeFile(videoPath, Buffer.from([1, 2, 3, 4]));
    const ref = {
      attachmentId: "sha256:" + "9".repeat(64),
      name: "clip.mp4",
      bytes: 4,
    };
    let delivered: unknown;
    const router = {
      run: async (request: { mediaKind?: string; images: unknown[] }) => {
        assert.equal(request.mediaKind, "video");
        assert.equal(request.images.length, 2);
        return {
          summary: "A short clip with two sampled frames.",
          details: ["The camera view changes."],
          uncertainties: ["Fine motion between sampled frames is not observed."],
          providerId: "test-provider",
          modelId: "test-vision",
        };
      },
    } as unknown as VisionRouter;
    const pipeline = createDshVisionPipeline({
      imageHostPath: () => { throw new Error("frames already carry data URLs"); },
      fileHostPath: (value) => value.attachmentId === ref.attachmentId ? videoPath : undefined,
    }, {
      router,
      dshBridge: {
        publishVisionResult: async (message) => { delivered = message; },
      },
      ffmpeg: {
        ffprobePath: "ffprobe-test",
        probeDuration: async () => 4,
        run: async (_command, args) => {
          await writeFile(args[args.length - 1]!, Buffer.from([137, 80, 78, 71]));
        },
      },
    });
    const result = await pipeline.analyzeVideo({
      requestId: "vision-request-42",
      video: toDshVideoAttachment(ref),
      prompt: "分析镜头变化",
    }, { maxFrames: 2 });
    assert.equal(result.deliveredToDsh, true);
    assert.ok(delivered);
    assert.deepEqual(delivered, {
      kind: "vision.result",
      requestId: "vision-request-42",
      task: "video-frames",
      result: {
        summary: "Batch 1: A short clip with two sampled frames.",
        details: ["[Batch 1] The camera view changes."],
        extractedText: [],
        uncertainties: ["[Batch 1] Fine motion between sampled frames is not observed."],
        providerId: "test-provider",
        modelId: "test-vision",
      },
      attachmentIds: [ref.attachmentId],
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
