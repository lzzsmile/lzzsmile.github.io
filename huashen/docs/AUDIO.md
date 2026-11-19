# 实时声音模块

## 已实现的能力

化身使用手机本地的 Web Audio 和 AudioWorklet 处理麦克风输入。声音处理结果输出为音轨，和角色画面一起交给 MediaRecorder。默认不通过扬声器播放自己的声音；开启耳机监听后，才把同一条处理结果送到音频输出。

| 预设 | 核心处理 |
| --- | --- |
| 原声 | 不移调，保留原有音高；仍有一致的缓冲、高通和输出保护 |
| 清亮 | 适度升调，减少低频并增加明亮度 |
| 低沉 | 适度降调，调整低频与高频平衡 |
| 卡通 | 较明显的升调与音色调整 |
| 机械 | 环形调制形成电子音，并调整中频与饱和度 |
| 怪兽 | 降调、少量机械调制和饱和效果 |

效果强度调节的是处理参数。移调保持输出采样数量和录制时间轴，不通过加速、慢放整个录音实现。

当前实现属于**实时音高与声音风格效果**：没有独立的共振峰转换算法，没有 AI 说话人转换，也不复刻某个人的声线。均衡器调整不等同于独立共振峰处理。粒度移调可能产生颗粒感，尤其在强效果、低音和持续长音上；请通过实际讲话试听选择合适强度。

## 处理链

麦克风输入经过 65 Hz 高通、AudioWorklet 移调／机械效果、三段均衡、动态压缩、安全限幅和可调同步延迟，再输出到 `MediaStreamAudioDestinationNode`。

Worklet 使用两个移动读头和余弦交叉淡化，在循环缓冲区中读取音频。每个输入采样对应一个输出采样。音频块内不创建新的采样数组，音量读数以约每秒 15 次发送给界面。

`original` 和效果强度为零时使用单一延迟读头，避免两个静止读头造成梳状滤波。正常讲话电平下，安全限幅近似透明。较大输入会受到压缩和限幅，因此“原声”并不表示逐位保存未经处理的麦克风数据。

## iPhone 用户手势与生命周期

开启相机按钮应先同步调用 `voiceEngine.prime()`，再等待摄像头／麦克风授权。`start()` 重用这个已解锁的 AudioContext，避免把创建和恢复音频上下文拖到权限弹窗返回之后。

```ts
const engine = new VoiceEngine();
engine.prime(); // 点击处理函数中，在第一个 await 之前
const cameraStream = await navigator.mediaDevices.getUserMedia({
  audio: true,
  video: true,
});
const processed = await engine.start(cameraStream, {
  preset: 'deep',
  intensity: 0.7,
  monitor: false,
  syncOffsetMs: 0,
});
```

`stop()` 关闭本模块拥有的 AudioContext 和处理后音轨，不停止调用方持有的原始麦克风轨道。主应用负责关闭摄像头及原始麦克风。

`onStateChange` 和 `onError` 用于发现音频上下文暂停、系统中断和处理器错误。不能在这些情况下继续把“正在录制”视为声音正常的保证。AudioWorklet 的独立音频线程也不等于 iPhone 允许应用锁屏或后台连续拍摄。

## 延迟与嘴型

移调窗口为 90 ms，最小读头延迟约 8 ms，名义缓冲中心为 **53 ms**。`getLatencyMs()` 另加压缩器预读的估计值约 6 ms、浏览器报告的 `baseLatency` 和用户设置的音频同步补偿。

这是**估计值**，不是手机实测的端到端延迟。粒度读头有一定时间跨度，摄像头、人脸识别、渲染、编码、扬声器／耳机路由也影响最终结果。应用不会把这个估计值自动再加一次到音频延迟中。

设置页的音画同步补偿应在实际成片上调整：

- 声音先到：延迟声音。
- 声音比画面晚：延迟录制画面。
- 换用耳机或改变音频路由后：重新试录检查。

耳机监听默认关闭。监听可以检查声音效果，但最终以保存的视频为准；监听本身还包含耳机或扬声器路径的延迟。

## 自动验证与实际验证

在源码目录运行：

```sh
node --import tsx --test tests/audio.test.mjs tests/audio-engine.test.mjs
```

自动测试验证合成单频信号的移调方向与频率、采样数不变、原声延迟后的波形、机械效果频率边带、静音、异常参数、峰值范围，以及 priming 重用、监听路由和轨道所有权。这些测试不代替真实人声听感或 iPhone 连续拍摄验证。

正式长视频前应在实际设备上检查：

1. 先录几秒，听正常讲话、轻声、笑声、快速讲话是否清晰。
2. 检查句首和句尾，确认没有明显丢音、爆音或尾音截断。
3. 说“爸爸、泡泡”等口型明显的短句，回放检查同步。
4. 同时开启目标角色、真人五官、变声和目标画质，逐步测试到计划拍摄时长。
5. 检查来电、耳机断开、切后台后应用的提示与已保存片段。

内置“设备兼容性自检”使用合成信号测试基础管线；不能由此宣称已经验证真人声音自然度或任意时长的录制稳定性。

## 参考

- [MDN：AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)
- [MDN：MediaStreamAudioDestinationNode](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamAudioDestinationNode)
- [MDN：使用 AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Using_AudioWorklet)

音频处理代码为本项目实现。模型、素材及其他依赖的许可见项目许可说明。
