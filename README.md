<div align="center">
  <img src="./web/public/brand/vanillaspeak-128.png" alt="" width="88" />
  <h1>VanillaSpeak</h1>
  <p><strong>打开浏览器，就能加入你的 TeamSpeak。</strong></p>
  <p>A self-hosted browser voice client for TeamSpeak 3 &amp; TeamSpeak 6.</p>
  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-0f766e?style=flat-square" alt="AGPL-3.0-only" /></a>
  </p>
</div>

## 版本

当前上游基线为 [WebSpeak v0.3.5](https://github.com/EchoSixHIYA/WebSpeak-client-for-TeamSpeak/releases/tag/v0.3.5)。

VanillaSpeak 使用 `v<上游版本>-r<修订号>` 发布。同一 WebSpeak 基线上的发布依次使用 `-r1`、`-r2` 等，升级上游基线后从 `-r1` 重新开始。

发布时统一更新根目录、`web` 和 `mobile` 的包版本及锁文件，并同步 Android 的 `versionName`。Android 的 `versionCode` 每次递增，跨上游基线也继续递增。发布标签指向已合并到 `master` 的提交。参见 [VanillaSpeak Releases](https://github.com/Lorikein12138/VanillaSpeak/releases)。

## 容器镜像

正式 Release 会构建并验证 Linux AMD64 镜像，随后发布到 [Docker Hub](https://hub.docker.com/r/lorikein12138/vanillaspeak) 和 [GHCR](https://github.com/Lorikein12138/VanillaSpeak/pkgs/container/vanillaspeak)。可用发布标签标识具体版本，例如 `v0.3.5-r1`。`latest` 跟随 GitHub 上的最新正式 Release。

发布工作流使用 GitHub Actions 的 `DOCKERHUB_USERNAME` 变量、`DOCKERHUB_TOKEN` 密钥和内置 `GITHUB_TOKEN`。可从 `master` 手动重跑已发布的版本。
