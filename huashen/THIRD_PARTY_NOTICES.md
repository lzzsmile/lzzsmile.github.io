# 第三方组件与素材来源

本项目界面、内置简约 3D 角色、示例珊瑚机器人和实时 DSP 处理代码为本项目生成。第三方组件保持其原有许可；项目自身许可不覆盖或替代下列第三方许可。

| 组件 | 发布版本 | 许可 | 官方来源 |
| --- | --- | --- | --- |
| React / React DOM | 19.2.0 | MIT | https://github.com/facebook/react |
| Scheduler | 0.27.0 | MIT | https://github.com/facebook/react |
| Three.js | 0.180.0 | MIT | https://github.com/mrdoob/three.js |
| fflate | 0.8.2 | MIT | https://github.com/101arrowz/fflate |
| MediaPipe Tasks Vision JS / WASM | 0.10.32 | Apache-2.0 | https://github.com/google-ai-edge/mediapipe |

已随附这些运行依赖的许可文本于 `licenses/`，并保留编译产物内的第三方许可注释。开发依赖由 `source/package-lock.json` 锁定，安装后各自的完整许可随 npm 包提供。

## MediaPipe 模型

- 文件：`models/face_landmarker.task`。
- 来源：[Google 官方模型下载](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)。
- 大小：3,758,596 bytes。
- SHA-256：`64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`。
- 用途：本地人脸关键点与表情检测。
- [Google Face Landmarker 文档](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)。
- [Google Face Mesh V2 模型卡](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf)列明 Apache License 2.0；相关 Apache-2.0 许可文本已包含。

此项目没有使用参考截图中的角色网格、纹理或原视频，也不包含第三方商业 IP 角色库。用户导入的模型和贴图保留各自原有权利与许可。
