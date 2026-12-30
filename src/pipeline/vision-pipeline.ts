import type { ImageAttachment, VisionObservation, VisionRequest } from "../types.js";
import { forwardVisionResult, type DshMessageBridge } from "../dsh-bridge/message.js";
import { saveVisualMemory, type VisualLearningPolicy, type VisualMemoryRecord, type VisualMemoryStore } from "../learning/visual-memory.js";
import { createModelingReferencePacket, type ModelingReferencePacket } from "../modeling/visual-reference.js";
import { VisionRouter } from "../vision-router/router.js";
import { toVideoFrameVisionRequest, type VideoAnalysisRequest, type VideoAttachment, type VideoFrameExtractor } from "../media/video.js";

export interface VisionAttachmentResolver {
  /** Resolve a DSH-owned attachment handle to bytes; do not guess filesystem paths or fetch arbitrary URLs. */
  resolveImage(image: ImageAttachment): Promise<ImageAttachment>;
}

export interface ModelingSkillBridge {
  submitReference(packet: ModelingReferencePacket): Promise<{ accepted: boolean; taskId?: string }>;
}

export interface VisionPipelineOptions {
  router: VisionRouter;
  attachmentResolver: VisionAttachmentResolver;
  dshBridge: DshMessageBridge;
  videoExtractor: VideoFrameExtractor;
  visualMemoryStore?: VisualMemoryStore;
  learningPolicy?: VisualLearningPolicy;
  modelingBridge?: ModelingSkillBridge;
  createId?: () => string;
  /** Per-provider request batch size; total user images are not capped by this setting. */
  maxImagesPerBatch?: number;
}

export interface VisionPipelineResult {
  observation: VisionObservation;
  memory: VisualMemoryRecord | null;
  modelingPacket: ModelingReferencePacket | null;
  modelingTaskId?: string;
  deliveredToDsh: true;
}

export class VisionPipeline {
  private readonly createId: () => string;
  private readonly maxImagesPerBatch: number;

  constructor(private readonly options: VisionPipelineOptions) {
    this.createId = options.createId ?? (() => crypto.randomUUID());
    this.maxImagesPerBatch = Math.max(1, Math.floor(options.maxImagesPerBatch ?? 8));
  }

  async analyzeImages(
    request: VisionRequest,
    options: { saveMemory?: boolean; sendToModeling?: boolean } = {}
  ): Promise<VisionPipelineResult> {
    if (!request.images.length) throw new Error("VISION_INPUT_EMPTY");
    const resolved = await Promise.all(request.images.map((image) =>
      this.options.attachmentResolver.resolveImage(image)
    ));
    const readyRequest: VisionRequest = { ...request, images: resolved };
    return this.runAndDeliver(readyRequest, request.sourceAttachmentIds ?? request.images.map((image) => image.id), options);
  }

  async analyzeVideo(
    request: VideoAnalysisRequest,
    options: { saveMemory?: boolean; sendToModeling?: boolean; maxFrames?: number; maxDurationSeconds?: number } = {}
  ): Promise<VisionPipelineResult> {
    const maxFrames = options.maxFrames ?? request.maxFrames ?? 24;
    const frames = await this.options.videoExtractor.extract(request.video, {
      maxFrames,
      maxDurationSeconds: options.maxDurationSeconds ?? 900
    });
    if (!frames.length) throw new Error("VIDEO_FRAME_EXTRACTION_EMPTY");
    const resolvedFrames = await Promise.all(frames.map(async (frame) => ({
      ...frame,
      image: await this.options.attachmentResolver.resolveImage(frame.image)
    })));
    const frameRequest = toVideoFrameVisionRequest(request, resolvedFrames);
    const videoRequest: VisionRequest = {
      ...frameRequest,
      sourceAttachmentIds: [request.video.id]
    };
    return this.runAndDeliver(videoRequest, [request.video.id], options);
  }

  private async runAndDeliver(
    request: VisionRequest,
    sourceAttachmentIds: string[],
    options: { saveMemory?: boolean; sendToModeling?: boolean }
  ): Promise<VisionPipelineResult> {
    const batches: VisionObservation[] = [];
    for (let offset = 0; offset < request.images.length; offset += this.maxImagesPerBatch) {
      const batchIndex = Math.floor(offset / this.maxImagesPerBatch) + 1;
      const batchImages = request.images.slice(offset, offset + this.maxImagesPerBatch);
      batches.push(await this.options.router.run({
        ...request,
        images: batchImages,
        prompt: [
          request.prompt ?? "",
          `Image batch ${batchIndex}; this is one part of a larger user submission.`,
          "Analyze this batch independently and preserve distinguishing details."
        ].filter(Boolean).join("\\n")
      }));
    }
    const observation: VisionObservation = {
      summary: batches.map((item, index) => `Batch ${index + 1}: ${item.summary}`).join("\\n"),
      details: batches.flatMap((item, index) => item.details.map((detail) => `[Batch ${index + 1}] ${detail}`)),
      extractedText: batches.flatMap((item) => item.extractedText ?? []),
      uncertainties: batches.flatMap((item, index) => item.uncertainties.map((note) => `[Batch ${index + 1}] ${note}`)),
      providerId: [...new Set(batches.map((item) => item.providerId))].join(","),
      modelId: [...new Set(batches.map((item) => item.modelId))].join(",")
    };
    const deliveryRequest = { ...request, sourceAttachmentIds };
    await forwardVisionResult(this.options.dshBridge, deliveryRequest, observation);

    let memory: VisualMemoryRecord | null = null;
    if (options.saveMemory && this.options.visualMemoryStore && this.options.learningPolicy?.enabled) {
      memory = await saveVisualMemory(
        this.options.visualMemoryStore,
        this.options.learningPolicy,
        deliveryRequest,
        observation,
        this.createId()
      );
    }

    let modelingPacket: ModelingReferencePacket | null = null;
    let modelingTaskId: string | undefined;
    if (options.sendToModeling && this.options.modelingBridge) {
      modelingPacket = createModelingReferencePacket(deliveryRequest, observation);
      const handoff = await this.options.modelingBridge.submitReference(modelingPacket);
      if (!handoff.accepted) throw new Error("MODELING_SKILL_REJECTED_REFERENCE");
      modelingTaskId = handoff.taskId;
    }

    return { observation, memory, modelingPacket, modelingTaskId, deliveredToDsh: true };
  }
}
