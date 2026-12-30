# 大肥鱼多模态视觉神经（DSH Vision Skill）

独立 DSH Skill：统一处理图片、视频关键帧和多视角三维模型参考，并把结构化视觉成果交给 DSH 原聊天通道与 3D 建模 Skill。

> 当前分支已加入可执行的流水线编排与 OpenAI-compatible 视觉 Provider 适配器。真正运行仍需 DSH 主程序提供附件解析、现有消息桥接、隔离视频解码器和 3D Skill 调用适配器；没有这些真实适配器时不会伪称端到端已接通。

## 能力

- 图片：JPEG、PNG、WEBP、GIF、BMP、AVIF、TIFF、HEIC（实际解码与模型支持范围由部署适配器决定）。
- 视频：MP4、WebM、MOV/QuickTime、Matroska、MPEG、OGG、AVI、3GP、M4V 等常见容器；必须由隔离解码器确认实际编码兼容性。
- 多模态分析：物体、场景、OCR、比较、模型外观、几何结构、部件、比例、材质、颜色、纹理和遮挡。
- 视频理解：抽取多个关键帧，保留时间戳，分析动作线索、视角变化和场景变化。
- 视觉学习记录：在用户明确同意且策略开启时保存带来源的待审核记录。
- 3D Skill 联动：生成结构化建模参考包，并通过适配器提交给真实建模 Skill。
- DSH 聊天回传：通过 `DshMessageBridge` 写回 DSH 现有会话，不另建聊天 API。
- OpenAI-compatible Provider：可连接本地或远端视觉模型；远端必须 HTTPS，本地 HTTP 仅允许 loopback。

## 流水线

```
DSH 图片/视频附件
  -> DSH 附件解析器
  -> 图片校验 / 视频隔离抽帧
  -> 视觉模型路由与分析
  -> DSH 原聊天通道回传
  -> (可选) 视觉记忆待审核
  -> (可选) 3D Skill 建模参考交接
  -> 模型对照与迭代（由 3D Skill 实现）
```

## 快速开始

需要 Node.js 20+。

```bash
npm install
npm run typecheck
npm test
```

### 视觉模型配置

实现时传入 `OpenAICompatibleVisionProvider` 的完整 Chat Completions endpoint、模型 ID 和安全配置中读取的 API key。不要把密钥写入仓库。图片必须由 DSH 的 `VisionAttachmentResolver` 从受控附件存储读取并转换为 base64 data URL；Provider 不会抓取任意 source URL。

### DSH 集成接口

- `createDshVisionPipeline`：一键把 DSH 附件服务、视觉路由、视频解码器、现有会话消息桥接和可选建模桥接装配成可执行流水线。
- `NodeDshAttachmentResolver`：通过宿主提供的附件 ID → 文件路径回调读取图像，并生成视觉模型 data URL；不会自行猜测附件路径。
- `CallbackDshMessageBridge`：将结果交给宿主现有会话消息写入回调，不创建第二套聊天 API。
- `DshVideoPathResolver` + `FfmpegVideoFrameExtractor`：通过 DSH 的 `fileHostPath` 解析持久视频引用，缺少时长元数据时先用 FFprobe 探测，再由 FFmpeg 抽取 PNG 关键帧并保留时间戳。需要宿主提供附件服务、FFmpeg 和 FFprobe。
- `HttpModelingSkillBridge`：向 loopback/HTTPS 的建模参考接收端提交结构化数据。
- 接线示例与宿主要求见 `docs/runtime-adapters.md`。

## 重要边界

- “支持常见图片/视频”不等于任意编码、任意大小都能无条件解码；不支持的输入应清楚报错。
- 大批量素材采用分批处理；视频采用关键帧采样，不把全部帧无上限塞入模型上下文。
- 单张图无法可靠恢复被遮挡的背面或真实尺寸；多视角与尺度参照会显著改善建模。
- 视觉记忆不是模型训练。记忆默认关闭；训练集收录和权重更新需要单独授权、审核与训练流程。
- 不推断图片中人物身份；仅描述可见内容。

## 项目状态

当前分支加入了图片/视频统一流水线、OpenAI-compatible Provider、来源追踪、聊天桥接调用、视觉记忆可选保存和 3D Skill 参考交接，以及自动化测试。运行时适配器已加入，但仍待 DSH 主程序把附件服务、现有会话消息写入器和视频附件存储接入这些回调；3D Skill 接收端也需启动并由建模 worker 消费任务。尚未完成 Windows 10 实机端到端验收。
