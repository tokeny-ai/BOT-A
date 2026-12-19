<h1 align="center">BOT-A</h1>

<p align="center">
  自托管的个人 AI 助手。用语音或文字交流，随时查看图表和后台任务进度。<br>
  <sub>A self-hosted personal AI assistant built with React Native and Pi Agent.</sub>
</p>

<p align="center">
  <a href="#本地试用">本地试用</a> ·
  <a href="#部署自己的实例">部署指南</a> ·
  <a href="#english-quick-start">English quick start</a>
</p>

<p align="center">
  <a href="docs/screenshots/weather.png"><img src="docs/screenshots/weather.png" width="32%" alt="雨天的跑步建议、逐小时降雨概率和提醒选项"></a>
  <a href="docs/screenshots/voice.png"><img src="docs/screenshots/voice.png" width="32%" alt="深色模式下的语音对话，展示《地出》照片、讲解和追问选项"></a>
  <a href="docs/screenshots/worker.png"><img src="docs/screenshots/worker.png" width="32%" alt="讨论咖啡店的销售数据，输入框上方同步显示后台制作 PPT 的进度"></a>
</p>

<p align="center">
  <b>看天气选跑步时间　·　边聊边看照片　·　做月报时继续提问</b><br>
  <sub>Android 模拟器截图，使用演示数据。点击可查看原图。《地出》摄影 <a href="https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg">NASA / Bill Anders</a>。</sub>
</p>

## 能做什么

| 场景 | 使用方式 |
| --- | --- |
| 语音对话 | Android 在设备上运行 Silero VAD。播报时检测到可能的插话会暂时降低音量，持续确认人声后停止播报。 |
| 图文展示 | 模型决定何时展示图片、数据、对比表、路线和选项。语音讲解和屏幕正文分别生成。 |
| 长任务 | 后台 Pi worker 独立制作 PPT、Word、Excel 和文本文件。手机显示阶段进度，交付后可预览或收起提醒。 |
| 连续记忆 | 历史、文件、提醒和个人目标保存在自己的实例中。可用 `/画像`、`/目标`、`/记录` 查看，使用 `/暂停画像` 暂停提取。 |
| 网络工具 | 可接入搜索、公开网页、天气和图片查询。可选的 Chromium 容器支持浏览和截图。 |

## 本地试用

需要 Node.js 22.19 以上和 npm。演示环境包含本地模拟模型，无需 API Key，可测试登录、对话和工具流程。模型回答是预设的，不能用它衡量实际推理质量。

```sh
git clone https://github.com/tokeny-ai/BOT-A.git
cd BOT-A/server
npm ci
npm run demo
```

服务监听 `127.0.0.1:8787`。首次运行会显示账号 `owner` 和随机密码。打开 [管理页](http://127.0.0.1:8787/admin) 调整设置。忘记演示密码时，先停止服务再运行 `npm run demo -- --reset-password`。演示数据与正式数据独立。

### Android

准备 JDK 17 或 21、Android SDK 36、NDK 27.1.12297006 和已授权的 ADB 设备。保持服务运行，在仓库根目录另开终端。

```sh
cd mobile
npm ci
adb reverse tcp:8787 tcp:8787
cd android
./gradlew :app:assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

Windows 下使用 `gradlew.bat`。本机联调使用 Android 的调试签名，手机通过 ADB 访问电脑。首次安装依赖会生成本地地址文件，以后安装不会覆盖已设置的地址。多个设备连接时，请用 `adb -s <serial>` 明确目标。

### iOS

在 macOS 上准备 Xcode、Ruby 和 CocoaPods。进入 `mobile` 安装 npm 依赖，再执行 `bundle install` 和 `cd ios && bundle exec pod install`。用 Xcode 打开生成的工作区，设置自己的签名团队与 Bundle ID。iPhone 真机需要可访问的 HTTPS 服务。iOS 的音频路径与 Android 有差异，当前主要验证平台为 Android。

## 部署自己的实例

准备已解析的域名、Docker Compose v2 和可用的 80、443 端口。从仓库根目录执行以下命令。

```sh
cp .env.example .env
cd server
npm ci
npm run password
cd ..
```

记下仅显示一次的登录密码，将命令生成的 `PASSWORD_HASH` 一行写入根目录的 `.env`，并设置下列变量。

| 变量 | 用途 |
| --- | --- |
| `DOMAIN` | 仅填域名，如 `bot.example.com`。Caddy 负责 HTTPS。 |
| `ACCOUNT_NAME`、`PASSWORD_HASH` | 唯一的登录账号和密码哈希。服务没有注册入口。 |
| `MODEL_BASE_URL`、`MODEL_ID`、`MODEL_API_KEY` | 支持 Chat Completions、流式输出和工具调用的服务。选择支持 JSON 输出的模型以使用文档和展示功能。 |
| `DASHSCOPE_API_KEY` | 可选。开启阿里云语音需要账号有权使用对应识别、合成模型。 |
| `DEEPSEEK_SEARCH_KEY` | 可选。使用 DeepSeek 官方地址时也可复用有搜索权限的模型密钥。 |
| `ASSISTANT_INSTRUCTIONS` | 可选。设置个人助手的偏好与表达风格。 |

```sh
docker compose up -d --build
docker compose ps
```

访问 `https://你的域名/healthz` 检查状态，访问 `/admin` 管理模型和功能。使用正式模型时，请先确认费用和额度。部分个性化提取功能依赖 DeepSeek 官方服务。文字和语音可以分开配置。

### 可选的浏览器

在根目录运行以下命令生成独立的浏览器令牌，保存至 `.env` 中的 `BROWSER_TOKEN`。浏览器没有对外发布端口，通过内部网络向服务端请求公开网页资源。

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
docker compose -f compose.yaml -f compose.browser.yaml up -d --build
```

### 将自己的域名打进 App

在 `mobile` 目录中执行，替换示例域名。手机上只需登录。

```sh
npm ci
npm run endpoint -- https://bot.example.com
node scripts/signing.cjs
cd android
./gradlew :app:assembleRelease
```

只在首次签名时运行 `signing.cjs`。请单独备份 `mobile/android/personal.p12` 和 `personal.properties`。后续升级使用同一份签名。Windows 也可从 `mobile` 运行 `./scripts/build-android.ps1 -Origin https://bot.example.com`。

## 数据和隐私

- 每个实例供一个人使用。Docker 将聊天、文件、记忆和任务保存在 `bot_data` 卷内的 SQLite 数据库。升级前备份数据卷。执行 `docker compose down -v` 会删除卷。
- 自托管服务仍会把请求所需的对话和上下文发给配置的模型服务。语音识别和合成会使用云端语音服务。搜索、图片和地图操作会访问外部服务。
- 定位需用户授权。Android 使用系统地理编码。需要离线城市估算时，可自行提供有权使用的 UTF-8 数据文件 `mobile/android/app/src/main/assets/nearby-city.csv`，每行按 `纬度,经度,城市名` 排列，无表头。该文件默认不提交。
- 请勿提交密钥、签名材料、真实对话、数据库、私人截图和安装包。不要把个人实例的管理权限交给其他人。

## 开发与测试

| 路径 | 内容 |
| --- | --- |
| [mobile](mobile/) | React Native 客户端、原生音频与文件预览 |
| [server](server/) | Pi 工具、记忆、语音、文档、单用户 API 和网页管理页 |
| [browser](browser/) | 可选的隔离 Chromium 服务 |

```sh
cd server
npm ci
npm test
cd ../mobile
npm ci
npm run typecheck
npm test -- --runInBand
```

## English quick start

Use Node.js 22.19+ and npm. Run `npm ci && npm run demo` in `server/`. Save the generated password for the local account `owner`. The local demo uses a simulated model and binds to loopback. Open [the admin page](http://127.0.0.1:8787/admin). In `mobile/`, run `npm ci`, then follow the Android commands above.

For a real model, copy `.env.example` to `.env`, run `npm run password` in `server/`, and set your domain, account, password hash, model endpoint, model ID and key. Run `docker compose up -d --build` at the repository root. Set the HTTPS endpoint in the app before building. Keep your signing keys and database private. Hosted services may process requests and charge for usage.

## 许可

项目使用 [MIT](LICENSE) 许可。随附代码和模型的声明见 [第三方说明](THIRD_PARTY_NOTICES.md)。
