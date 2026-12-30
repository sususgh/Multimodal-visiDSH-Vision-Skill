import type { VisionObservation, VisionRequest } from "../types.js";

export interface ModelingReferencePacket {
  sourceRequestId: string;
  sourceAttachmentIds: string[];
  sourceMediaKind: "image" | "video";
  frameTimestampsSeconds: number[];
  visualSummary: string;
  observedFeatures: string[];
  materialAndColorNotes: string[];
  geometryNotes: string[];
  scaleAndCameraUncertainties: string[];
  recommendedViews: string[];
  /** A modeling agent must validate dimensions; image estimates are not measurements. */
  measurementWarning: string;
}

export function createModelingReferencePacket(
  request: VisionRequest,
  observation: VisionObservation
): ModelingReferencePacket {
  return {
    sourceRequestId: request.requestId,
    sourceAttachmentIds: request.sourceAttachmentIds ?? request.images.map((image) => image.id),
    sourceMediaKind: request.mediaKind ?? "image",
    frameTimestampsSeconds: request.frameTimestampsSeconds ?? [],
    visualSummary: observation.summary,
    observedFeatures: observation.details,
    materialAndColorNotes: observation.details.filter((item) =>
      /material|texture|color|colour|材质|纹理|颜色/i.test(item)
    ),
    geometryNotes: observation.details.filter((item) =>
      /shape|geometry|edge|curve|proportion|形状|结构|轮廓|比例/i.test(item)
    ),
    scaleAndCameraUncertainties: observation.uncertainties,
    recommendedViews: ["front", "side", "back", "top", "detail"],
    measurementWarning: "单张或未标定图片不能可靠提供真实尺寸；建模前需多视角、尺度参照或人工确认。"
  };
}
