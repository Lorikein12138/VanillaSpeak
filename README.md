<div align="center">

<img src="./web/branding/VanillaClub-rounded-square-1024.png" alt="VanillaSpeak Logo" width="128" />

# VanillaSpeak

[![Node.js](https://img.shields.io/badge/Node.js-22.12.0+-5FA04E.svg)](https://nodejs.org/)
[![Vue](https://img.shields.io/badge/Vue-3-4FC08D.svg)](https://vuejs.org/)
[![WebRTC](https://img.shields.io/badge/Voice-WebRTC-0F766E.svg)](https://webrtc.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED.svg)](https://hub.docker.com/r/lorikein12138/vanillaspeak)
[![License](https://img.shields.io/badge/License-AGPL--3.0--only-475569.svg)](./LICENSE)

**打开浏览器，就能加入你的 TeamSpeak。**

</div>

## 项目概述

VanillaSpeak 是面向 TeamSpeak 3 和 TeamSpeak 6 的自托管网页语音客户端。将它部署在能访问现有 TeamSpeak 服务器的主机上，把网页链接发给朋友，他们就能在浏览器里加入频道、开麦和聊天，无需安装桌面客户端。

## 核心功能

- **实时语音** — 支持语音激活、麦克风测试、[自动增益](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.4.0/docs/MICROPHONE_AGC.md)和[本地降噪](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.4.0/docs/MICROPHONE_DENOISE.md)，也可以单独调节每位成员的音量。
- **频道与消息** — 在频道树中查看成员和发言状态，切换频道，发送频道消息或私聊。
- **轻量模式** — 桌面端从外观菜单进入 HTML 轻量模式（`/lite/plain/`），也可切换至兼容模式（`/lite/`）。切换模式会断开当前语音连接。
- **屏幕共享** — 在桌面浏览器中分享屏幕、窗口或标签页，共享时可调整画质，支持在标签页间切换共享画面与语音房间、全屏预览或收起聊天面板。屏幕共享默认允许直连观众通过自己的上传带宽向同频道最多两人转发，可在播放器关闭。网关可在 WebRTC 可用时提供兜底转发。
- **身份与邀请** — 导入或导出 TeamSpeak 3 身份，收藏常用服务器，通过邀请链接加入。
- **外观与扩展** — 日间 Pro 为默认主题，另有夜间 Pro、原版日间和夜间。Pro 主题支持调整侧栏宽度、交换面板和在手机上切换服务器。支持安装第三方[皮肤](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.4.0/docs/SKIN_DEVELOPMENT.md)和[插件](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.4.0/docs/PLUGIN_DEVELOPMENT.md)。
- **管理控制台** — 设置目标服务器和访问规则，管理邀请与在线会话，查看日志和备份数据。

## 技术栈

| 组件 | 技术 |
| --- | --- |
| 网页客户端 | Vue 3、TypeScript、Pinia、Vite |
| 服务端网关 | Node.js 22.12+、TypeScript、Express 5、WebSocket |
| 语音与协议 | Opus、WebRTC（werift）、`@honeybbq/teamspeak` |
| 数据存储 | SQLite |

## 快速部署

准备一台安装了 Docker 和 Docker Compose 的 Linux AMD64 主机，以及一台可从该主机访问的 TeamSpeak 服务器。两者可以部署在同一台机器上。普通语音连接无需配置 TeamSpeak Query 凭据。

### 使用发布镜像

在空目录中新建 `compose.yaml`。示例使用宿主机网络，**启动前请用防火墙限制 `3040/TCP` 的访问，只允许本机或受信任的管理端和反向代理连接**。

```yaml
services:
  webspeak:
    image: lorikein12138/vanillaspeak:latest
    restart: unless-stopped
    network_mode: host
    volumes:
      - webspeak-data:/data

volumes:
  webspeak-data:
```

在该目录中启动服务，等待容器状态变为 `healthy`。

```bash
docker compose up -d
docker compose ps
```

默认使用 [Docker Hub](https://hub.docker.com/r/lorikein12138/vanillaspeak) 镜像。也可将 `image` 改为 `ghcr.io/lorikein12138/vanillaspeak:latest`，从 [GHCR](https://github.com/Lorikein12138/VanillaSpeak/pkgs/container/vanillaspeak) 拉取。两个仓库的 `latest` 都跟随最新正式版。需要固定版本时，可选用 [已发布的版本标签](https://github.com/Lorikein12138/VanillaSpeak/releases)。

### 从源码构建

仓库内的 [docker-compose.yml](./docker-compose.yml) 使用本地 [Dockerfile](./Dockerfile) 构建镜像。在未启动上述镜像实例的主机上执行以下命令。

```bash
git clone https://github.com/Lorikein12138/VanillaSpeak.git
cd VanillaSpeak
docker compose up -d --build
```

## 首次配置

1. **修改管理员密码。** 在部署主机上打开 `http://localhost:3040/admin`，或通过 SSH 端口转发访问。首次登录的用户名和密码均为 `admin`，请立即设置至少 12 个字符的新密码。
2. **连接 TeamSpeak。** 在「服务器」页选择固定实例模式，填写目标地址，例如 `ts.example.com#9987`。默认语音端口为 `9987/UDP`，请确保网关能访问该端口。
3. **启用 HTTPS。** 将网页和 WebSocket 一并反向代理到 `127.0.0.1:3040`。远程用户需要通过 HTTPS 打开网页，并允许浏览器使用麦克风。下方示例适用于同机运行的 Caddy，请替换为自己的域名。

   ```caddyfile
   voice.example.com {
     reverse_proxy 127.0.0.1:3040
   }
   ```

4. **加入频道。** 打开 `https://voice.example.com/join`，输入昵称并连接。确认能看到频道和成员后，即可分享链接。

### 语音网络与数据备份

- **WebRTC** — 启用后，需在防火墙和安全组放行控制台显示的 UDP 端口范围，默认为 `40000–40099/UDP`。网页反向代理只处理 HTTP 和 WebSocket。若网页域名经由隧道或 CDN，请在控制台填写可直达网关的公网媒体地址。详见[语音网络配置](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.4.0/docs/CLOUDFLARE_TUNNEL_VOICE.md)。
- **数据卷** — 两种部署方式均将 `webspeak-data` 挂载到容器的 `/data`。备份或迁移时请保留完整数据卷，尤其是数据库 `webspeak.db` 和配套密钥 `master.key`。
- **前端与网关分离** — 单独构建前端时，用 `VITE_WEBSPEAK_GATEWAY_ORIGIN` 指定网关的 HTTPS 来源，并在网关通过 `WEBSPEAK_FRONTEND_ORIGIN` 配置可信前端来源。常规容器部署与 Android 嵌入式网关默认同源。需要服务器渲染 SEO 元数据的站点应由网关提供首页，静态前端默认禁止收录。 [上游部署指南](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.4.0/deploy/split-web/README.md)

## 版本与许可

VanillaSpeak 基于 [WebSpeak](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak) 开发，当前上游基线为 [v0.4.0](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.4.0)。发布标签采用 `v<上游版本>-r<修订号>`，例如 `v0.4.0-r1` 表示该基线上的首次发布。更新上游基线后，修订号从 `r1` 重新开始。

多语文档见 [WebSpeak v0.4.0 文档目录](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/tree/v0.4.0/docs)，上游更新记录见 [WebSpeak Releases](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases)。

项目采用 [AGPL-3.0-only](./LICENSE) 许可。上游来源、修改记录和第三方许可见 [NOTICE.md](./NOTICE.md)。
