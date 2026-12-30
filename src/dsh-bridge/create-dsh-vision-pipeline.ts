import type { VisualLearningPolicy, VisualMemoryStore } from "../learning/visual-memory.js";
import { FfmpegVideoFrameExtractor, type FfmpegVideoExtractorOptions } from "../media/ffmpeg-video-extractor.js";
import { DshVideoPathResolver, type DshFileAttachmentHost, type DshFileAttachmentRef } from "../media/dsh-video-attachment.js";
import { VisionPipeline, type ModelingSkillBridge } from "../pipeline/vision-pipeline.js";
import type { VisionRouter } from "../vision-router/router.js";
import type { DshMessageBridge } from "./message.js";
import { NodeDshAttachmentResolver, type DshImageAttachmentRef } from "./node-host-adapters.js";

export interface DshVisionAttachmentHost extends DshFileAttachmentHost {
  imageHostPath(ref: DshImageAttachmentRef): string | undefined;
}

export interface CreateDshVisionPipelineOptions {
  router: VisionRouter;
  dshBridge: DshMessageBridge;
  ffmpeg?: FfmpegVideoExtractorOptions;
  maxImageBytes?: number;
  maxVideoBytes?: number;
  maxImagesPerBatch?: number;
  visualMemoryStore?: VisualMemoryStore;
  learningPolicy?: VisualLearningPolicy;
  modelingBridge?: ModelingSkillBridge;
  createId?: () => string;
}

/**
 * Wire the Vision Skill to the real DSH attachment store and an existing-session
 * publisher. The host supplies only durable-ref resolvers; no path or URL is
 * accepted from a user-controlled attachment payload.
 */
export function createDshVisionPipeline(
  host: DshVisionAttachmentHost,
  options: CreateDshVisionPipelineOptions,
): VisionPipeline {
  const attachmentResolver = new NodeDshAttachmentResolver({
    imagePath: (ref) => host.imageHostPath(ref),
    maxImageBytes: options.maxImageBytes,
  });
  const videoPathResolver = new DshVideoPathResolver({
    fileHostPath: (ref: DshFileAttachmentRef) => host.fileHostPath(ref),
  }, options.maxVideoBytes);
  const videoExtractor = new FfmpegVideoFrameExtractor(videoPathResolver, options.ffmpeg);

  return new VisionPipeline({
    router: options.router,
    attachmentResolver,
    dshBridge: options.dshBridge,
    videoExtractor,
    ...(options.maxImagesPerBatch === undefined ? {} : { maxImagesPerBatch: options.maxImagesPerBatch }),
    ...(options.visualMemoryStore === undefined ? {} : { visualMemoryStore: options.visualMemoryStore }),
    ...(options.learningPolicy === undefined ? {} : { learningPolicy: options.learningPolicy }),
    ...(options.modelingBridge === undefined ? {} : { modelingBridge: options.modelingBridge }),
    ...(options.createId === undefined ? {} : { createId: options.createId }),
  });
}
