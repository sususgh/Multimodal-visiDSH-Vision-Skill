import test from "node:test";
import assert from "node:assert/strict";
import type { ImageAttachment, VisionObservation, VisionProvider, VisionRequest } from "../src/types.js";
import { VisionRouter } from "../src/vision-router/router.js";
import { VisionPipeline } from "../src/pipeline/vision-pipeline.js";
import type { VideoFrameExtractor } from "../src/media/video.js";

const observation: VisionObservation = {
  summary: "A detailed object reference.",
  details: ["Rounded geometry", "Blue painted metal material", "Three visible components"],
  extractedText: [],
  uncertainties: ["Rear surface is occluded"],
  providerId: "test",
  modelId: "test-vision"
};

const image = (id: string): ImageAttachment => ({
  id, name: `${id}.png`, mimeType: "image/png", sizeBytes: 1200,
  source: `dsh-attachment://${id}`, dataUrl: "data:image/png;base64,aGVsbG8="
});

const provider: VisionProvider = {
  id: "test", modelId: "test-vision",
  capabilities: new Set(["describe", "objects", "scene", "ocr", "compare", "video-frames", "modeling-brief"]),
  supportsMimeTypes: new Set(["image/png"]),
  async analyze(_request: VisionRequest) { return observation; }
};

test("image pipeline resolves DSH attachment, returns result to existing chat and hands off modeling brief", async () => {
  const sent: unknown[] = [];
  const modeled: unknown[] = [];
  const pipeline = new VisionPipeline({
    router: new VisionRouter({ providers: [provider] }),
    attachmentResolver: { async resolveImage(item) { return { ...item, dataUrl: item.dataUrl }; } },
    dshBridge: { async publishVisionResult(message) { sent.push(message); } },
    videoExtractor: { async extract() { return []; } } as unknown as VideoFrameExtractor,
    modelingBridge: { async submitReference(packet) { modeled.push(packet); return { accepted: true, taskId: "model-task-1" }; } }
  });
  const result = await pipeline.analyzeImages({
    requestId: "image-flow-1", task: "modeling-brief", images: [image("photo-1")]
  }, { sendToModeling: true });
  assert.equal(sent.length, 1);
  assert.equal(modeled.length, 1);
  assert.equal(result.deliveredToDsh, true);
  assert.equal(result.modelingTaskId, "model-task-1");
});

test("video pipeline samples frames and preserves original video attachment as source", async () => {
  const sent: Array<{ attachmentIds: string[]; task: string }> = [];
  let frameCount = 0;
  const pipeline = new VisionPipeline({
    router: new VisionRouter({ providers: [provider] }),
    attachmentResolver: { async resolveImage(item) { return item; } },
    dshBridge: { async publishVisionResult(message) { sent.push({ attachmentIds: message.attachmentIds, task: message.task }); } },
    videoExtractor: {
      async extract(_video, options) {
        frameCount = options.maxFrames;
        return [{ index: 0, timestampSeconds: 1.5, image: image("frame-1") }];
      }
    }
  });
  await pipeline.analyzeVideo({
    requestId: "video-flow-1",
    video: { id: "video-1", name: "clip.mp4", mimeType: "video/mp4", sizeBytes: 4096, source: "dsh-attachment://video-1" }
  });
  assert.equal(frameCount, 24);
  assert.deepEqual(sent[0]?.attachmentIds, ["video-1"]);
  assert.equal(sent[0]?.task, "video-frames");
});

test("large image collections are analyzed in bounded batches without dropping source images", async () => {
  let calls = 0;
  let received = 0;
  const countingProvider: VisionProvider = {
    ...provider,
    async analyze(request) {
      calls += 1;
      received += request.images.length;
      return observation;
    }
  };
  const sent: unknown[] = [];
  const pipeline = new VisionPipeline({
    router: new VisionRouter({ providers: [countingProvider] }),
    attachmentResolver: { async resolveImage(item) { return item; } },
    dshBridge: { async publishVisionResult(message) { sent.push(message); } },
    videoExtractor: { async extract() { return []; } } as unknown as VideoFrameExtractor,
    maxImagesPerBatch: 4
  });
  const images = Array.from({ length: 10 }, (_, index) => image(`batch-${index}`));
  await pipeline.analyzeImages({ requestId: "batch-flow", task: "compare", images });
  assert.equal(calls, 3);
  assert.equal(received, 10);
  assert.equal(sent.length, 1);
});
