import test from "node:test";
import assert from "node:assert/strict";
import { saveVisualMemory } from "../src/learning/visual-memory.js";
import { createModelingReferencePacket } from "../src/modeling/visual-reference.js";

const request = {
  requestId: "vision-3d-1",
  task: "modeling-brief" as const,
  images: [{
    id: "photo-1", name: "object.png", mimeType: "image/png" as const,
    sizeBytes: 1200, source: "dsh-attachment://photo-1"
  }]
};
const observation = {
  summary: "A small mechanical object.",
  details: ["Curved geometry and dark metal-like material."],
  uncertainties: ["Rear side is not visible."],
  providerId: "test-provider",
  modelId: "test-vision-model"
};

test("visual memory remains off unless explicitly enabled", async () => {
  let saved = false;
  const store = { async save() { saved = true; } };
  const result = await saveVisualMemory(
    store, { enabled: false, requireUserConsent: true, requireReviewBeforeTraining: true },
    request, observation, "mem-1"
  );
  assert.equal(result, null);
  assert.equal(saved, false);
});

test("modeling packet preserves uncertainty and source attachment", () => {
  const packet = createModelingReferencePacket(request, observation);
  assert.deepEqual(packet.sourceAttachmentIds, ["photo-1"]);
  assert.match(packet.measurementWarning, /真实尺寸/);
  assert.deepEqual(packet.scaleAndCameraUncertainties, ["Rear side is not visible."]);
});
