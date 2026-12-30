# 大肥鱼多模态视觉神经（DSH Vision Skill）

独立的 DSH Skill：为大肥鱼补上图片输入、视觉模型路由、图像理解、OCR、多图比较与视频帧分析能力。

> 当前版本是可集成的视觉接入层与适配框架。它不会凭空让纯文本模型获得视觉能力；必须配置兼容的视觉模型或视觉服务，未配置时会明确报告原因。

## 核心能力

- 图片输入与格式/大小校验：JPEG、PNG、WEBP、GIF、BMP（由适配器声明具体支持范围）。
- 视觉能力探测：检测当前模型是否支持图像输入。
- 智能路由：优先使用当前会话视觉模型；否则选择已配置且能力匹配的视觉后端。
- 图像理解：场景、物体、结构、颜色、材质等分析（由视觉后端执行）。
- OCR：通过可插拔 OCR 提供商识别文字与版面。
- 多图分析：比较差异、共同点及前后关系。
- 视频帧分析：接收上游抽帧结果，分析关键帧与变化。
- DSH 聊天桥接：将结构化结果交回 DSH 现有消息通道，不另建聊天 API。
- 3D 建模协作：输出供 DSH-3D-Engine-Skill / BlenderDA 使用的建模需求，不把视觉分析误报为已生成模型。

## 架构

```
DSH Chat / Image Upload
        |
   Vision Input
        |
 Validation & Normalization
        |
 Capability Detector
        |
   Vision Router ------> Configured Vision Provider
        |                         |
        |                    OCR Provider
        |                         |
        +------ Analysis Result <-+
                     |
             DSH Existing Bridge
                     |
             Chat / 3D Skill
```

## 快速开始

需要 Node.js 18+。

```bash
npm install
npm test
npm run typecheck
```

视觉服务通过实现 `VisionProvider` 接口接入。服务地址、模型名称和密钥应通过 DSH 安全配置/环境变量注入，不要提交密钥到仓库。

## 能力边界与安全

- 纯文本模型不支持图片时，不能直接读取图片内容。
- 未配置视觉后端时返回 `VISION_PROVIDER_UNAVAILABLE`，不会编造识别结果。
- 文件校验不等于恶意文件扫描；生产环境应增加隔离、超时、资源上限与内容安全检查。
- 人物身份识别不属于本 Skill 的目标；可以描述可见外观、姿态、服饰和场景，但不推断身份。
- 模型及 OCR 引擎的许可证由各自上游决定，部署前必须逐项核对。

## 项目状态

初始骨架已建立：接口、路由、输入校验、桥接协议与基础测试。具体视觉模型适配器、DSH 客户端事件接线和 Windows 10 真实环境验收仍需在目标 DSH 版本中完成。
