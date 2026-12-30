import type { ImageMime, VisionTask } from "../types.js";

export interface ProviderDescriptor {
  id: string;
  modelId: string;
  endpointKind: "local" | "openai-compatible" | "vendor";
  capabilities: readonly VisionTask[];
  supportedMimeTypes: readonly ImageMime[];
  /** A non-secret configuration key; never store the credential itself here. */
  credentialRef?: string;
}

export function validateProviderDescriptor(provider: ProviderDescriptor): string[] {
  const errors: string[] = [];
  if (!provider.id.trim()) errors.push("PROVIDER_ID_REQUIRED");
  if (!provider.modelId.trim()) errors.push("MODEL_ID_REQUIRED");
  if (provider.capabilities.length === 0) errors.push("PROVIDER_CAPABILITIES_EMPTY");
  if (provider.supportedMimeTypes.length === 0) errors.push("PROVIDER_IMAGE_FORMATS_EMPTY");
  return errors;
}
