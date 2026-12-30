import type { ModelingReferencePacket } from "./visual-reference.js";
import type { ModelingSkillBridge } from "../pipeline/vision-pipeline.js";

export interface HttpModelingBridgeOptions {
  endpoint: string;
  bearerToken?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/** HTTP adapter for a locally hosted DSH-3D-Engine-Skill reference-ingest service. */
export class HttpModelingSkillBridge implements ModelingSkillBridge {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: HttpModelingBridgeOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    const url = new URL(options.endpoint);
    const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    if (url.protocol !== "https:" && !loopback) throw new Error("MODELING_ENDPOINT_MUST_USE_HTTPS_OR_LOOPBACK");
  }

  async submitReference(packet: ModelingReferencePacket): Promise<{ accepted: boolean; taskId?: string }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 30_000);
    try {
      const response = await this.fetchImpl(this.options.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.options.bearerToken ? { authorization: `Bearer ${this.options.bearerToken}` } : {})
        },
        body: JSON.stringify(packet),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`MODELING_SKILL_HTTP_${response.status}:${(await response.text()).slice(0, 1000)}`);
      const result = await response.json() as { accepted?: unknown; taskId?: unknown };
      if (result.accepted !== true) return { accepted: false };
      return { accepted: true, ...(typeof result.taskId === "string" ? { taskId: result.taskId } : {}) };
    } finally {
      clearTimeout(timeout);
    }
  }
}
