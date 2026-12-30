import type { ModelCapability, VisionProvider, VisionRequest, VisionObservation } from "../types.js";
import { validateImageAttachment } from "../image-input/validate.js";

export class VisionRoutingError extends Error {
  constructor(
    public readonly code: "VISION_INPUT_INVALID" | "VISION_PROVIDER_UNAVAILABLE" | "VISION_TASK_UNSUPPORTED",
    message: string
  ) {
    super(message);
    this.name = "VisionRoutingError";
  }
}

export interface VisionRouterOptions {
  providers: readonly VisionProvider[];
  currentModel?: ModelCapability;
}

export class VisionRouter {
  constructor(private readonly options: VisionRouterOptions) {}

  async run(request: VisionRequest): Promise<VisionObservation> {
    if (request.images.length === 0) {
      throw new VisionRoutingError("VISION_INPUT_INVALID", "No image attachments were supplied.");
    }

    const validationErrors = request.images.flatMap((image) =>
      validateImageAttachment(image).map((code) => `${image.name}: ${code}`)
    );
    if (validationErrors.length) {
      throw new VisionRoutingError("VISION_INPUT_INVALID", validationErrors.join("; "));
    }

    const current = this.options.currentModel;
    const provider = this.options.providers.find((candidate) =>
      candidate.capabilities.has(request.task) &&
      request.images.every((image) => candidate.supportsMimeTypes.has(image.mimeType)) &&
      (!current || current.acceptsImages)
    ) ?? this.options.providers.find((candidate) =>
      candidate.capabilities.has(request.task) &&
      request.images.every((image) => candidate.supportsMimeTypes.has(image.mimeType))
    );

    if (!provider) {
      throw new VisionRoutingError(
        "VISION_PROVIDER_UNAVAILABLE",
        "No configured vision provider supports this task and image format."
      );
    }
    if (!provider.capabilities.has(request.task)) {
      throw new VisionRoutingError("VISION_TASK_UNSUPPORTED", `Task not supported: ${request.task}`);
    }
    return provider.analyze(request);
  }
}
