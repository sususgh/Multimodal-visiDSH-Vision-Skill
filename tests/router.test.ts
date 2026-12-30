import test from "node:test";
import assert from "node:assert/strict";
import { VisionRouter, VisionRoutingError } from "../src/vision-router/router.js";

const image = {
  id: "img-1", name: "test.png", mimeType: "image/png" as const,
  sizeBytes: 1024, source: "dsh-attachment://img-1"
};

test("reports missing visual backend instead of fabricating recognition", async () => {
  const router = new VisionRouter({ providers: [] });
  await assert.rejects(
    router.run({ requestId: "r1", task: "describe", images: [image] }),
    (error: unknown) => error instanceof VisionRoutingError &&
      error.code === "VISION_PROVIDER_UNAVAILABLE"
  );
});

test("rejects oversized image attachments", async () => {
  const router = new VisionRouter({ providers: [] });
  await assert.rejects(
    router.run({
      requestId: "r2", task: "describe",
      images: [{ ...image, sizeBytes: 99 * 1024 * 1024 }]
    }),
    (error: unknown) => error instanceof VisionRoutingError &&
      error.code === "VISION_INPUT_INVALID"
  );
});
