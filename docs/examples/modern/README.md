# 日间模式Pro / 夜间模式Pro

两款内置皮肤改编自 OddTurtleHead 提交的 [PR #95](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/pull/95)（`18dcd64`），以 AGPL-3.0-only 随 WebSpeak 发布。选择器中保留原日间和夜间模式。

## 修改和验证

- `skin.css` 管理共同样式，`light.css` 和 `dark.css` 提供各自的表面与交互差异。打包时从 [VanillaSpeak 配色](../../../web/src/styles/appearance.css)生成两款皮肤的语义颜色。
- [打包脚本](../../../web/scripts/build-modern-skins.mjs) 从[随包目录](../../../src/shared/skin-catalog.ts)读取元数据，生成 manifest 并通过前端导入器校验。在仓库根目录执行以下命令。

```sh
npm run skin:modern:build
node --import tsx --test web/src/services/skin-pack.test.ts src/admin/skin-registry.test.ts
```

前端构建时，Vite 将两款随包皮肤预编译为按需加载的模块。首页和加入页可直接加载对应模块。如果模块加载失败或版本不匹配，客户端会读取同版本的 .wskin 归档。

提交源码和 `web/public/skins/modern-{light,dark}.wskin`。已发布包有变化时同步递增目录版本，便于浏览器更新缓存。

第三方作者可在自己的开放皮肤中复用[工作区策略](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/blob/v0.3.9/docs/SKIN_DEVELOPMENT.md#可选分栏工作区与紧凑连接表单--split-workspace-and-compact-join-form)，使用独立 ID 和版本。包内的私有类选择器可能随客户端变化，建议优先使用文档公开的 `data-ws-part`。
