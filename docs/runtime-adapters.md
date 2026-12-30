# Runtime adapter setup

The TypeScript package now includes concrete Node adapters and a `createDshVisionPipeline` factory. The DSH host still has to pass its trusted attachment service, router/provider, and existing-session message publisher into the factory. This is intentional: the Skill must not guess attachment paths, expose a second chat endpoint, or invent a 3D Skill protocol.

## Image attachment resolution

Use `createDshVisionPipeline(ctx.attachments, options)` to wire the real host attachment store, image resolver, video path resolver, FFmpeg extractor, router and DSH message bridge together. The image callback must pass the complete DSH image reference (`attachmentId`, `mediaType`, `bytes`, `width`, `height`, and optional `name`) to `imageHostPath`; an ID alone is insufficient. Only pass references that came from the authenticated DSH conversation attachment records.

## Existing conversation delivery

Use `CallbackDshMessageBridge` and bind its callback to the host's existing conversation event/message writer. The callback receives a `vision.result` envelope and must write it into the same session stream used by the current DSH chat UI. Do not POST to a second chat API. The MO repository's current `/chat` route is MO pet chat memory, not proof of a DSH main-chat write API; the host-specific publisher must be wired by the DSH integration layer.

## Video keyframes

Install FFmpeg and FFprobe on the DSH host. Convert a durable DSH generic file reference with `toDshVideoAttachment({ attachmentId, name, bytes })`, then construct `DshVideoPathResolver` from the DSH attachment service's `fileHostPath` method and pass it to `FfmpegVideoFrameExtractor`. The resolver checks the durable reference and actual file size; it never accepts a user path or URL. If duration metadata is absent, the extractor calls FFprobe before choosing sample timestamps. It caps frame count, duration and image dimensions, returns PNG data URLs, preserves timestamps, and removes temporary frame files.

## 3D Skill handoff

Configure `HttpModelingSkillBridge` only after a DSH-3D-Engine-Skill receiver is running. It accepts HTTPS or loopback endpoints and requires a JSON response with `accepted: true` and optional `taskId`. The current DSH-3D-Engine-Skill repository has CLI and Blender script examples but no reference-ingest HTTP service yet, so do not mark modeling handoff complete until that receiver is implemented and tested.

## Security

- Local HTTP is allowed only on loopback; remote endpoints must use HTTPS.
- Attachment IDs are resolved by the host, never treated as paths or URLs.
- Do not persist images or training data unless the user explicitly enables the visual-memory policy.
- Provider/model credentials remain in host configuration and are never written into learning records.
