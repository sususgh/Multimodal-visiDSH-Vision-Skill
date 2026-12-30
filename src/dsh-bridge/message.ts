import type { VisionObservation, VisionRequest } from "../types.js";

/** Adapter contract: implement this with DSH's existing conversation/message pipeline. */
export interface DshMessageBridge {
  publishVisionResult(message: {
    kind: "vision.result";
    requestId: string;
    task: VisionRequest["task"];
    result: VisionObservation;
    /** Original user attachments, not transient extracted video-frame IDs. */
    attachmentIds: string[];
  }): Promise<void>;
}

export async function forwardVisionResult(
  bridge: DshMessageBridge,
  request: VisionRequest,
  result: VisionObservation
): Promise<void> {
  await bridge.publishVisionResult({
    kind: "vision.result",
    requestId: request.requestId,
    task: request.task,
    result,
    attachmentIds: request.sourceAttachmentIds ?? request.images.map((image) => image.id)
  });
}
