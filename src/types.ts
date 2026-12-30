export type ImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "image/bmp"
  | "image/avif"
  | "image/tiff"
  | "image/heic";

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: ImageMime;
  sizeBytes: number;
  /** Existing DSH attachment handle; never treat it as a public URL or local path. */
  source: string;
  width?: number;
  height?: number;
  /** Populated by the DSH-owned attachment resolver immediately before provider invocation. */
  dataUrl?: string;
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
  /** Original image/video attachment IDs, distinct from sampled video frame IDs. */
  sourceAttachmentIds?: string[];
  mediaKind?: "image" | "video";
  frameTimestampsSeconds?: number[];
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
