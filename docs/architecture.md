# Architecture and integration contract

## Provider adapter

Implement `VisionProvider` for each selected backend (local or remote). The adapter owns transport, authentication, retries, timeout, response parsing and provider-specific image encoding. Secrets must be injected at runtime.

## DSH integration

The DSH client should pass its existing attachment handles to this Skill. The Skill returns a `VisionObservation`; the DSH bridge publishes it through the existing conversation pipeline. Do not introduce a parallel chat endpoint.

## OCR

OCR is represented as the `ocr` task. A provider may implement OCR itself or call a separately configured OCR engine. Keep extracted text separate from visual interpretation.

## Video

The video subsystem upstream must extract bounded keyframes and pass them as `video-frames` requests. This package does not yet decode arbitrary video containers.

## 3D handoff

For `modeling-brief`, return observed geometry, approximate proportions, visible materials, camera limitations and uncertainties. A downstream 3D skill performs mesh generation and reports its own execution status.
