import type { VisionObservation, VisionRequest } from "../types.js";

export interface VisualMemoryRecord {
  id: string;
  sourceAttachmentIds: string[];
  sourceRequestId: string;
  createdAt: string;
  task: VisionRequest["task"];
  summary: string;
  details: string[];
  extractedText: string[];
  uncertainties: string[];
  providerId: string;
  modelId: string;
  /** Records are searchable knowledge, not automatically training data or model-weight updates. */
  status: "pending-review" | "approved" | "rejected";
}

export interface VisualMemoryStore {
  save(record: VisualMemoryRecord): Promise<void>;
}

export interface VisualLearningPolicy {
  enabled: boolean;
  requireUserConsent: true;
  requireReviewBeforeTraining: true;
}

export async function saveVisualMemory(
  store: VisualMemoryStore,
  policy: VisualLearningPolicy,
  request: VisionRequest,
  observation: VisionObservation,
  id: string
): Promise<VisualMemoryRecord | null> {
  if (!policy.enabled) return null;

  const record: VisualMemoryRecord = {
    id,
    sourceAttachmentIds: request.sourceAttachmentIds ?? request.images.map((image) => image.id),
    sourceRequestId: request.requestId,
    createdAt: new Date().toISOString(),
    task: request.task,
    summary: observation.summary,
    details: observation.details,
    extractedText: observation.extractedText ?? [],
    uncertainties: observation.uncertainties,
    providerId: observation.providerId,
    modelId: observation.modelId,
    status: "pending-review"
  };

  await store.save(record);
  return record;
}
