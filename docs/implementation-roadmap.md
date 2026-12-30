# 实施路线与真实接线要求

## 本分支第一阶段：统一图片/视频流水线

- `VisionPipeline.analyzeImages`：解析 DSH 附件、调用视觉路由、将结果送回 DSH 现有消息桥。
- `VisionPipeline.analyzeVideo`：调用隔离视频抽帧器，逐帧解析图片，保留时间戳和原始视频来源 ID，再走同一视觉路由。
- 可选保存视觉记忆；只有用户明确开启并满足策略时才写入，记录默认进入待审核状态。
- 可选向 3D Skill 交付结构化建模参考包；接收端必须显式确认接收。

## 真实部署仍需由 DSH 主仓库提供的适配器

本 Skill 不猜测 DSH 内部事件名、附件存储位置或消息总线 API。目标 DSH 版本需要实现：

1. `VisionAttachmentResolver`：从 DSH 附件 ID 读取受控文件字节并生成 MIME 正确的 base64 data URL。
2. `DshMessageBridge`：把 `vision.result` 作为原会话中的消息/附件结果写回现有聊天通道。
3. `VideoFrameExtractor`：使用隔离的 FFmpeg 或等价解码器，限制文件大小、时长、分辨率、帧数、CPU/内存和超时。
4. `ModelingSkillBridge`：调用实际安装的 DSH 3D Skill/MCP 工具，并将参考包映射到它的真实输入 schema。

## 视觉模型 Provider

提供 OpenAI-compatible Chat Completions 适配器，支持本地或远端视觉模型。配置时传入完整 endpoint、模型 ID 和从安全配置读取的 API key。远端 endpoint 必须 HTTPS；本地服务仅允许 loopback HTTP。图片必须由 DSH 附件解析器转换为 data URL，绝不把任意附件 source URL 直接交给模型服务。

## 文件格式与“所有图片/视频”

“尽可能支持常见格式”不等于承诺任意编码均可解码。图片/视频格式由解码器和模型共同决定；不支持的格式应明确报错，必要时在隔离环境转换。通过分批、多分辨率和关键帧采样处理大批量素材，不能无限制地一次性塞入模型上下文。
