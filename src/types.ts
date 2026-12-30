export type ImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "image/bmp";

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: ImageMime;
  sizeBytes: number;
  /** Existing DSH attachment handle or provider-readable URI; never a guessed local path. */
  source: string;
  width?: number;
  height?: number;
}

export type VisionTask =
  | "describe"
  | "objects"
  | "scene"
  | "ocr"
  | "compare"
  | "video-frames"
  | "modeling-brief";

export interface VisionRequest {
  requestId: string;
  task: VisionTask;
  images: ImageAttachment[];
  prompt?: string;
  locale?: string;
}

export interface VisionObservation {
  summary: string;
  details: string[];
  extractedText?: string[];
  uncertainties: string[];
  providerId: string;
  modelId: string;
}

export interface VisionProvider {
  id: string;
  modelId: string;
  capabilities: ReadonlySet<VisionTask>;
  supportsMimeTypes: ReadonlySet<ImageMime>;
  analyze(request: VisionRequest): Promise<VisionObservation>;
}

export interface ModelCapability {
  modelId: string;
  acceptsImages: boolean;
  tasks: readonly VisionTask[];
}
