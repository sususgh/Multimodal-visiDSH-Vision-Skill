import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeDshAttachmentResolver, CallbackDshMessageBridge } from "../src/dsh-bridge/node-host-adapters.js";
import { FfmpegVideoFrameExtractor } from "../src/media/ffmpeg-video-extractor.js";

test("DSH attachment resolver converts a host-resolved image to a data URL", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dsh-vision-test-"));
  try {
    const file = join(dir, "reference.png");
    await writeFile(file, Buffer.from([1, 2, 3, 4]));
    const resolver = new NodeDshAttachmentResolver({ imagePath: (ref) => ref.attachmentId === "sha256:test" ? file : undefined });
    const result = await resolver.resolveImage({
      id: "sha256:test", name: "reference.png", mimeType: "image/png",
      sizeBytes: 4, width: 2, height: 2, source: "dsh-attachment"
    });
    assert.equal(result.dataUrl, "data:image/png;base64,AQIDBA==");
    assert.equal(result.sizeBytes, 4);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("resolver leaves already materialized FFmpeg frames untouched", async () => {
  const resolver = new NodeDshAttachmentResolver({ imagePath: () => { throw new Error("must not resolve"); } });
  const image = {
    id: "video:frame:0", name: "frame.png", mimeType: "image/png" as const,
    sizeBytes: 3, source: "ffmpeg", dataUrl: "data:image/png;base64,AQID"
  };
  assert.equal(await resolver.resolveImage(image), image);
});

test("FFmpeg extractor samples bounded frames and preserves timestamps", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dsh-vision-ffmpeg-test-"));
  try {
    const extractor = new FfmpegVideoFrameExtractor(
      { resolveVideoPath: async () => join(dir, "trusted-video.mp4") },
      { run: async (_command, args) => { await writeFile(args[args.length - 1]!, Buffer.from([137, 80, 78, 71])); } }
    );
    const frames = await extractor.extract({
      id: "video-1", name: "clip.mp4", mimeType: "video/mp4",
      sizeBytes: 1000, durationSeconds: 5, source: "dsh-handle"
    }, { maxFrames: 3, maxDurationSeconds: 10 });
    assert.equal(frames.length, 3);
    assert.deepEqual(frames.map((frame) => frame.index), [0, 1, 2]);
    assert.deepEqual(frames.map((frame) => frame.timestampSeconds), [0, 5 / 3, 10 / 3]);
    assert.ok(frames.every((frame) => frame.image.dataUrl?.startsWith("data:image/png;base64,")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("conversation bridge forwards the existing-session envelope unchanged", async () => {
  let received: unknown;
  const bridge = new CallbackDshMessageBridge(async (message) => { received = message; });
  const message = {
    kind: "vision.result" as const, requestId: "r1", task: "describe" as const,
    result: { summary: "ok", details: [], uncertainties: [], providerId: "local", modelId: "vision" },
    attachmentIds: ["sha256:source"]
  };
  await bridge.publishVisionResult(message);
  assert.deepEqual(received, message);
});
