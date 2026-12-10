# 语音传输、Cloudflare Tunnel 与 TURN

VanillaSpeak 默认使用直连优先的 ICE 策略。管理台「服务器 → 语音」允许为新连接选择自动、兼容或自适应语音模式。自动模式为直连客户端选用兼容模式，在受信代理报告 Cloudflare 入口时选用自适应模式。自适应路径按浏览器能力协商缓冲及编码，WebCodecs Opus 不可用时回退 PCM。现有连接在重连前沿用自己的配置。

Cloudflare Tunnel 可承载 HTTPS 和 WebSocket 信令。WebRTC 媒体使用单独的公网媒体地址与网关 UDP 端口。在 VanillaSpeak 的既有端口配置上核对防火墙、安全组和 NAT 映射，配置公网媒体地址时使用实际媒体网关可达的地址。只信任直接相邻反向代理的具体 IP 或 CIDR（`WEBSPEAK_TRUSTED_PROXIES`）。来自未受信来源的代理头不影响语音模式。现有语音加速中继和屏幕共享 ICE 各自配置。

需要 TURN 时可另行运行 coturn 或使用自有 TURN 服务，在管理台输入 TURN URL、TURN REST 共享密钥及凭证有效期。TURN 配置为空时按部署默认值继承。显式清空 URL 或移除密钥可停用其短期凭证。实例主密钥加密保存 TURN REST 共享密钥，管理接口只返回配置状态，已登录的语音会话获得短期凭证。支持的直连失败路径可自动发起一次 relay-only 重试，随后继续使用兼容传输。部署时分别验收实际直连候选、外网 TURN、证书配置与停止 TURN 后的回退。

通过环境变量设置时，TURN REST 使用 `WEBSPEAK_TURN_REST_URLS`、`WEBSPEAK_TURN_REST_SECRET` 和 `WEBSPEAK_TURN_REST_TTL_SECONDS`。静态 ICE 与策略在启动时读取 `WEBSPEAK_VOICE_ICE_SERVERS`、`WEBSPEAK_VOICE_ICE_TRANSPORT_POLICY` 和 `WEBSPEAK_VOICE_GATEWAY_ICE_TRANSPORT_POLICY`。其他语音变量及独立部署参考见 [上游语音指南](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/d3f06fea368853192dea2586c251d31d223ab757/docs/CLOUDFLARE_TUNNEL_VOICE.md)。
