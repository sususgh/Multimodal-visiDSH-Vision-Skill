import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DshVideoPathResolver, toDshVideoAttachment } from "../src/media/dsh-video-attachment.js";
import { FfmpegVideoFrameExtractor } from "../src/media/ffmpeg-video-extractor.js";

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
