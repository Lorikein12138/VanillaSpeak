# VanillaSpeak 归属与修改声明 · Attribution and modification notice

[VanillaSpeak](https://github.com/Lorikein12138/VanillaSpeak) 从上游 [WebSpeak](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak) 的 [v0.3.2](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.2) 导入，源提交为 [`a84f66b47d3916fb3d080d0f9b6f4cf3b4ba4ca0`](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/a84f66b47d3916fb3d080d0f9b6f4cf3b4ba4ca0)。导入日期为 2026-11-25。导入调整了文档引用、项目链接、Compose 本地构建和忽略规则，沿用 VanillaSpeak 的 PR 规范，排除上游 ILLUSIA 示例及其美术，并补齐 WASM 随附许可。项目沿用 [AGPL-3.0-only](./LICENSE)。

This VanillaSpeak snapshot imports WebSpeak v0.3.2 from the commit linked above. Imported on 2026-11-25. The import updates documentation, project links and ignore rules, builds the Compose service from local source, retains VanillaSpeak’s PR conventions, omits the upstream ILLUSIA example and its artwork, and includes the WASM third-party licenses. See the [upstream release notes](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.2) and [AGPL-3.0-only license](./LICENSE).

## 修改记录 · Modification history

- 2026-11-25 · VanillaSpeak 更新品牌、日夜外观和 Web 工作区，并调整公开入口与管理控制台。VanillaSpeak updated branding, day and night appearance, the web workspace, the public entry and the administration console.
- 2026-11-26 · VanillaSpeak 统一公开工作区、演示、后台和宿主界面的日夜外观，调整桌面语音共享入口和面板底部的聊天输入，新增前后端与 Docker 的 PR 验证，调整测试发现，精简根 README 并迁移归属声明。VanillaSpeak updated the day and night appearance across the public workspace, demo, admin console and host controls, moved desktop screen sharing to the workspace header, anchored the chat composer within its panel, added frontend, backend and Docker PR checks, updated test discovery, and moved attribution from the shortened README to this notice.

- 2026-11-28 · VanillaSpeak 同步 WebSpeak [v0.3.3](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.3)（源提交 [`9a12e2ee7b2033118aaf1f3495a3d890f679a6ad`](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/9a12e2ee7b2033118aaf1f3495a3d890f679a6ad)）的皮肤编译、恢复入口停靠、浮动避让、受控样式和文档示例。保留 VanillaSpeak 的品牌、日夜外观、语音界面、第三方扩展偏好、默认 ServerAdmin 隐藏和 CI；继续通过本项目源码或部署镜像更新，管理控制台只提供本地版本和部署状态。示例包随开发文档分发。VanillaSpeak incorporated WebSpeak v0.3.3 skin compilation, dockable recovery, floating control avoidance, protected style tokens and developer examples from the commit above. VanillaSpeak retains its branding, Day and Night themes, voice layout, extension preferences, filtering of the default ServerAdmin identity, and CI. Updates use this project's source or deployment image, while the admin console displays the local version and deployment status. Example packages are distributed with the developer docs.

- 2026-12-10 · VanillaSpeak 同步 WebSpeak [v0.3.4](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.4)（源提交 [`d3f06fea368853192dea2586c251d31d223ab757`](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/d3f06fea368853192dea2586c251d31d223ab757)）的自动后台音轨切换、GTCRN 降噪、语音与 TURN 配置，以及宿主恢复和插件停靠。内置外观为 Day 和 Night，第三方扩展须由用户授权，实例通过 VanillaSpeak 源码或部署镜像更新。VanillaSpeak incorporated automatic background audio routing, GTCRN suppression, voice and TURN settings, and dockable recovery controls and app shortcuts. The built-in themes are Day and Night, third-party extensions require user consent, and deployments update from VanillaSpeak source or their deployment image.

- 2026-12-15 · VanillaSpeak 同步 WebSpeak [v0.3.5](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.5) 的 TeamSpeak 连接解析与 SDK、语音重连与后台音频、频道提示音、插件修正及 Classic 4.1.22。内置提示音由 VanillaSpeak 合成。VanillaSpeak incorporated the v0.3.5 TeamSpeak resolver and SDK, voice reconnect and background audio, channel prompts, plugin fixes, and the Classic 4.1.22 theme. VanillaSpeak synthesizes the default tones.
- VanillaSpeak v0.3.5-r1 曾内置 WebSpeak Community 提供的 [Classic 4.1.22](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/tree/v0.3.5/docs/examples/ts3-classic-console)，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。自 v0.3.5-r2 起，内置主题为 Day 和 Night。VanillaSpeak v0.3.5-r1 bundled Classic 4.1.22 by WebSpeak Community under CC BY 4.0. Day and Night are the built-in themes as of v0.3.5-r2.

WebSpeak 的版权及贡献归属原作者与贡献者。VanillaSpeak 的修改由其贡献者保有相应版权。第三方材料随附的许可与归属继续适用。Copyright in WebSpeak and its contributions remains with the original authors and contributors. VanillaSpeak contributors retain their respective copyright in their changes. Third-party materials retain their accompanying licenses and attribution.

- 2026-12-21 · VanillaSpeak 同步 WebSpeak [v0.3.6](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.6) 的语音工作区、自动增益、扩展能力授权与商店更新，沿用本项目品牌和日间、夜间主题。VanillaSpeak adapted the v0.3.6 voice workspace, automatic gain control, extension capabilities and store updates for its own branding and Day and Night themes.

- 2026-12-27 · VanillaSpeak 同步 WebSpeak [v0.3.7](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.7)（[源提交](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/c9865237d75ef2dedd63c3d36c24a71a75b146a4)）的屏幕共享转发、语音恢复和工作区操作，保留本项目的 SEO、品牌设置和外观。 VanillaSpeak incorporated upstream screen sharing relay, voice recovery, and workspace controls while retaining its SEO, branding settings, and appearance.

- 2026-12-31 · VanillaSpeak 同步 WebSpeak [v0.3.8](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.8)（[源提交](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/e008a077e195ab94cbe9ab3d87300e71323b4ea1)）的语音传输、TeamSpeak 防洪管理、分离部署和Pro 布局，将日间 Pro 设为默认，并保留已有外观选择、SEO 与品牌设置。 VanillaSpeak incorporated upstream voice transport, TeamSpeak flood protection, split deployment, and Pro layouts with Day Pro as the default while retaining existing appearance selections, SEO, and branding.

- 2026-12-31 · VanillaSpeak 同步 WebSpeak [v0.3.9](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.9)（[源提交](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/a5ce8662fccab1d689a9482e9de5ebb6f5e3feba)），修复默认勾选“记住身份”时刷新页面可能更换 UID 的问题。VanillaSpeak adopted the upstream fix for restoring saved and imported TeamSpeak identities when the default remember setting is in effect.
- 2026-12-31 · VanillaSpeak 采用 WebSpeak 的 [Pro 布局修复和首屏预编译](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/06cc76ed2c8e286345a5fbc1fa776dd925fcf25c)，保留本地配色和第三方皮肤授权流程。VanillaSpeak adapted upstream Pro layout fixes and first-paint precompilation while retaining its palette and third-party skin approval flow.
- 2027-01-02 · VanillaSpeak 同步 WebSpeak [v0.4.0](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.4.0)（[源提交](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/commit/cd74865d176ae389fa681b707e0c1a4ff1ec5cb9)），采用轻量与兼容客户端、共享中调整画质和播放器释放修复，适配站点路由、品牌与 Pro 主题。VanillaSpeak adapted the upstream Lite clients, live screen sharing settings and player cleanup to its routing, branding and Pro themes.

## 贡献者 · Contributors

感谢协议 SDK 作者、代码与文档贡献者，以及独立皮肤的原始作者。Thanks to the SDK author, code and documentation contributors, and original skin authors.

- [HoneyBBQ](https://github.com/HoneyBBQ) — 上游 [teamspeak-js（`@honeybbq/teamspeak`）](https://github.com/HoneyBBQ/teamspeak-js) SDK 的作者，为 WebSpeak 提供底层 TeamSpeak 协议客户端能力。
- [ph1gros](https://github.com/ph1gros) — 在 [PR #48](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/48) 中报告并提供公开目标 IPv6 校验、管理员认证与会话、代理限流和 PCM 上行边界的安全审查、补丁及回归测试；相关问题由项目在 `dev` 分支重新实现并修复。[PR #46](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/46) 提供 TS3 版本识别修复及兼容性文档建议。Security findings, proposed fixes and regression tests; reimplemented on `dev`.
- [LainHE](https://github.com/LainHE) — [已合并 PR #2、#8、#28、#31–#35、#37、#38、#40](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pulls?q=is%3Apr+is%3Amerged+author%3ALainHE)，涉及浏览器报错翻译、缩放与首页布局、屏幕共享码率与观看者头像、中继目标校验与异常重连、可信代理校验、连接失败传递、音频故障报告及 WebRTC 失败时的资源清理。
- [TimmySheep](https://github.com/TimmySheep) — [已合并 PR #13、#15–#24](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pulls?q=is%3Apr+is%3Amerged+author%3ATimmySheep)，涉及 TS6 既有屏幕共享发现、屏幕比例、移动端语音/常亮/皮肤菜单、身份频道选项、PWA/主题、聊天历史、成员音频状态和麦克风权限等改进。
- [yichen11818](https://github.com/yichen11818) — [PR #25](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/25) 支持 TeamSpeak 注册昵称连接并保留昵称目标；[PR #51](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/51) 改进 KAAK 首次连接后的工作区保留与重连；[PR #27](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/27) 和 [PR #52](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/52) 提供 Discord 皮肤的原始设计与实现（提交署名 **yumi**），后由 WebSpeak 项目移植为[独立分发的 `.wskin` 皮肤](https://github.com/Huddle-Up-Forge/webspeak-skin-discord-voice)。

- [Jh_Harry](https://github.com/JhHarry) — [Persona 3](https://github.com/JhHarry/webspeak-skin-persona3)、[Persona 4](https://github.com/JhHarry/webspeak-skin-persona4) 和 [Persona 5](https://github.com/JhHarry/webspeak-skin-persona5) 的皮肤样式、构建脚本与打包。Theme styles, build scripts, and packaging for the three Persona skins.
- [OddTurtleHead](https://github.com/OddTurtleHead) — [PR #57](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/57) 为皮肤开放宿主装饰的定制接口，完善独立皮肤恢复入口，并提供两套示例皮肤。Host chrome theming, a protected skin recovery control, and two example skins.


## 许可证 · License

WebSpeak 使用 [AGPL-3.0-only](./LICENSE) 发布。第三方依赖的许可与归属见各自项目。

WebSpeak is distributed under [AGPL-3.0-only](./LICENSE). Third-party dependencies retain their respective licenses and attribution.

浏览器麦克风降噪许可正文随静态资源分发。Browser noise-suppression licenses ship with the static assets. [Noise-suppression notices](./web/public/audio-noise-licenses/NOTICE.txt)
浏览器 Opus 兼容播放许可正文随静态资源分发。Browser Opus decoder licenses ship with the static assets. [Opus decoder notices](./web/public/opus-decoder-license.txt)
