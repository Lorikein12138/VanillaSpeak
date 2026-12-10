# 麦克风降噪

音频设置提供关闭、浏览器、轻量（RNNoise）和强效（GTCRN）。新偏好默认使用 GTCRN。已有偏好迁移后，旧版关闭、浏览器与强效选择分别对应新版本的关闭、浏览器和 GTCRN。

RNNoise 和 GTCRN 的处理器、WASM 和模型由 VanillaSpeak 以同源静态资源提供。浏览器在本地完成降噪。所选模型需要 48 kHz 的 AudioContext 和 AudioWorklet。缺少支持或预加载失败时会尝试浏览器降噪，处理节点启动失败时当前连接可使用关闭降噪的路径。设置页显示实际生效的引擎与回退状态。麦克风测试可回放同一次测试的原始和处理后录音。

后台 WebRTC 音轨绕过这些处理图。参见 [后台与锁屏通话](./EXPERIMENTAL_BACKGROUND_CALLS.md)。静态分发随附 [降噪组件许可证](../web/public/audio-noise-licenses/NOTICE.txt)。
