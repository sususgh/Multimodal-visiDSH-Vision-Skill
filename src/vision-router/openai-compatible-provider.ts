import type { ImageMime, VisionObservation, VisionProvider, VisionRequest, VisionTask } from "../types.js";

export interface OpenAICompatibleVisionOptions {
  id: string;
  modelId: string;
  /** Full chat-completions endpoint, e.g. http://127.0.0.1:1234/v1/chat/completions. */
  endpoint: string;
  apiKey?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const IMAGE_MIMES: readonly ImageMime[] = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp",
  "image/avif", "image/tiff", "image/heic"
];

const TASKS: readonly VisionTask[] = [
  "describe", "objects", "scene", "ocr", "compare", "video-frames", "modeling-brief"
];

function parseObservation(content: string, providerId: string, modelId: string): VisionObservation {
  try {
    const parsed = JSON.parse(content) as Partial<VisionObservation>;
    if (typeof parsed.summary === "string" && Array.isArray(parsed.details)) {
      return {
        summary: parsed.summary,
        details: parsed.details.filter((item): item is string => typeof item === "string"),
        extractedText: Array.isArray(parsed.extractedText)
          ? parsed.extractedText.filter((item): item is string => typeof item === "string")
          : [],
        uncertainties: Array.isArray(parsed.uncertainties)
          ? parsed.uncertainties.filter((item): item is string => typeof item === "string")
          : [],
        providerId,
        modelId
      };
    }
  } catch {
    // Providers that ignore JSON mode still return useful text; keep it as a clearly labeled summary.
  }
  return {
    summary: content.trim(),
    details: [],
    extractedText: [],
    uncertainties: ["Provider response was not valid structured JSON; details may be incomplete."],
    providerId,
    modelId
  };
}

/** OpenAI-compatible multimodal adapter. DSH must resolve its own attachment handles to data URLs. */
export class OpenAICompatibleVisionProvider implements VisionProvider {
  readonly capabilities = new Set<VisionTask>(TASKS);
  readonly supportsMimeTypes = new Set<ImageMime>(IMAGE_MIMES);
  readonly id: string;
  readonly modelId: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: OpenAICompatibleVisionOptions) {
    this.id = options.id;
    this.modelId = options.modelId;
    this.fetchImpl = options.fetchImpl ?? fetch;
    const url = new URL(options.endpoint);
    if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1" && url.hostname !== "::1") {
      throw new Error("VISION_ENDPOINT_MUST_USE_HTTPS_OR_LOOPBACK");
    }
  }

  async analyze(request: VisionRequest): Promise<VisionObservation> {
    const content: Array<Record<string, unknown>> = [{
      type: "text",
      text: [
        "Analyze the supplied images for the requested task.",
        "Return JSON with keys: summary (string), details (string[]), extractedText (string[]), uncertainties (string[]).",
        "For 3D references, describe silhouette, parts, geometry, proportions, materials, colors, textures, visible viewpoints and occlusions.",
        "For video frames, use the frame timestamps in the prompt to describe changes over time. Separate observations from inferences.",
        `Task: ${request.task}`,
        request.prompt ?? ""
      ].join("\n")
    }];

    for (const image of request.images) {
      if (!image.dataUrl || !/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i.test(image.dataUrl)) {
        throw new Error(`VISION_IMAGE_BYTES_NOT_RESOLVED:${image.id}`);
      }
      content.push({ type: "image_url", image_url: { url: image.dataUrl } });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 90_000);
    try {
      const response = await this.fetchImpl(this.options.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.options.apiKey ? { authorization: `Bearer ${this.options.apiKey}` } : {})
        },
        body: JSON.stringify({
          model: this.modelId,
          messages: [{ role: "user", content }],
          temperature: 0.1,
          response_format: { type: "json_object" }
        }),
        signal: controller.signal
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 1000);
        throw new Error(`VISION_PROVIDER_HTTP_${response.status}:${detail}`);
      }
      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
      };
      const raw = payload.choices?.[0]?.message?.content;
      const text = typeof raw === "string"
        ? raw
        : Array.isArray(raw) ? raw.map((part) => part.text ?? "").join("\n") : "";
      if (!text.trim()) throw new Error("VISION_PROVIDER_EMPTY_RESPONSE");
      return parseObservation(text, this.id, this.modelId);
    } finally {
      clearTimeout(timeout);
    }
  }
}
