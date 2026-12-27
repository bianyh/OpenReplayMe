<div align="center">
  <a href="https://bianyh.github.io/OpenReplayMe/?lang=zh"><img width="56" height="56" src="assets/icon.svg" alt=""></a>
  <h1>OpenReplayMe</h1>
  <p><strong>想起一句话，就能找回那一页。在本机搜索笔记、文件和截图摘录。</strong></p>
  <p><a href="https://bianyh.github.io/OpenReplayMe/?lang=zh"><strong>▶ 直接体验</strong></a>　·　<a href="https://github.com/bianyh/OpenReplayMe/archive/refs/heads/main.zip">下载源码</a>　·　<a href="https://bianyh.github.io/AgentTown/gallery/?lang=zh">项目馆</a>　·　<a href="README.md">English</a></p>
  <a href="https://bianyh.github.io/OpenReplayMe/?lang=zh"><img src="demo.gif" width="100%" alt="OpenReplayMe · 使用示例数据的实际运行画面"></a>
</div>

## 一分钟找回一段记忆

1. [打开示例日记](https://bianyh.github.io/OpenReplayMe/?lang=zh)，输入 **纸鸢计划何时开幕？**，点击**找原文**。
2. 点击摘录，回到原始笔记。顺着下方的相关记忆，还能找到下雨时的备用场地。
3. 试试 `"纸鸢计划" #工作室 -室内`，或者选择日历里有颜色的日期。示例是虚构的，始终与你的个人日记分开。

**找原文**综合词频、标题、标签和问题覆盖度排序，中英文都可检索。结果逐段引用已保存的内容，可以直接打开出处。无需 API Key、远程模型或账号。

## 创建随身带走的日记

| 来源 | 如何收录 |
| --- | --- |
| 笔记或摘录 | 点**新建记忆**。可以填写来源或网址，作为剪藏保存。不会打开网址。 |
| 图片或窗口 | 点**导入 → 从图片或所选窗口识别文字**。粘贴截图、选择 PNG、JPEG 或 WebP，或使用系统选择器获取单帧画面。拖动框选，核对文字再保存。图片本身会被丢弃。 |
| 文档 | 预览 UTF-8 编码的 Markdown、MDX、TXT、CSV、LOG、SRT 或 VTT，勾选需要保留的文件。 |
| 笔记目录 | 在支持的桌面浏览器选择专用目录并确认。保持日记打开，自动收录新增和更新的 Markdown、TXT 快照。 |

文字识别使用项目自带的 [Tesseract](vendor/ocr/NOTICES.txt) 引擎和简体中文、英文语言包。点击识别时才从当前站点加载静态文件。下载完整项目并在本机启动后可断网识别。请校对识别结果。窗口截图依赖浏览器支持和授权，取得一帧后即关闭媒体轨道。

### 快速检索

- 组合 `"完整短语"`、`-排除词`、`#标签`、`type:file`、`type:clip`、`type:screen` 和 `is:pinned`。
- `after:2025-03-01 before:2025-04-01` 含 3 月 1 日，不含 4 月 1 日，按本地日期计算。
- 按 `/` 搜索，`N` 写笔记，`Ctrl/⌘ + Enter` 保存，`Alt + L` 上锁。回收站中的记忆可以恢复，永久删除后无法在日记中还原。

### 两天之间改了什么？

[**打开三版工作室清单的差异 →**](https://bianyh.github.io/OpenReplayMe/?lang=zh&tour=changes)

- 点击搜索结果上方的 **对比**，任选两条记忆。滑块按日期逐对切换，也能交换前后顺序。
- 在阅读台选择 **对比版本**，查看另存的版本及同名文件快照。文件按所显示的文件夹和文件名归组。不同路径的同名文件有可能归入同一组，请检查来源。
- 编辑默认覆盖当前记忆。勾选 **保留旧版本** 可以单独保存修改后的记忆。**将原文另存为笔记** 会打开一个新草稿，确认后才会保存。每个版本都占用容量，移动到回收站只影响选中的一条。
- 对比仅针对正文，统一换行后显示差异和两侧各两行上下文。大范围变化可能按整段替换展示。单侧超过 25,000 行时可分别打开原文。

## 保存个人内容前

**处理私密材料时，建议下载完整项目，使用单独的本机端口运行。** 每个浏览器来源保存一份日记。同一域名下的多个项目页可能共享同一个来源。公开演示适合体验虚构数据。

1. **创建日记**会新建一份空白档案。请妥善保管口令，没有找回服务。
2. **档案设置 → 下载加密备份**可以导出 `.orm` 文件。请在浏览器外保留备份。清理站点数据、浏览器回收空间或关闭隐私窗口，都可能造成丢失。
3. 在新环境中**恢复**，继续使用原备份口令。已有日记时可以**合并**，保留不同的修改版本。之前下载的备份仍使用各自原来的口令。
4. 从同一来源的旧版升级时，先创建加密日记，再在档案设置中选择**导入旧版档案**。核对并备份后，再单独移除旧版明文副本。

写入 IndexedDB 前，整本日记会先加密。使用 Web Crypto 的不可导出密钥，通过 [PBKDF2-HMAC-SHA256](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey) 迭代 600,000 次派生，每个密钥使用独立的 16 字节随机盐。使用 [AES-256-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams)，每次保存生成新的 12 字节 IV。保存时会在同一事务里核对版本，避免旧标签页覆盖后来的修改。口令和明文检索索引不写入数据库。

保护范围是保存的加密记录。解锁中的页面会显示明文，浏览器扩展、被篡改的代码或设备、剪贴板和已导出的文件都在保护范围之外。项目未经过独立安全审计。默认闲置五分钟自动锁定，未保存草稿会被清空。

### 容量和范围

每本最多 3,000 条或 16 MB 序列化文本，包含回收站。每次导入最多 100 个文件，单个上限 1 MB，合计 5 MB。可尝试隐藏正文中的邮箱和常见凭据字段，可能漏掉或误删内容，请检查预览。目录跟踪仅在页面可见时每 15 秒检查一次顶层文件，跳过隐藏文件和部分敏感文件名，按名称、大小和修改时间判断变动。只保存快照，不改原文件。锁定和关闭页面都会停止跟踪，无法还原两次检查之间的每次修改。

## 本地运行

解压 ZIP 后在项目目录中运行内置启动器，需要 Node.js 22 或更新版本。它只在本机回环地址提供应用文件，无需安装 npm 依赖。 请固定使用同一端口、浏览器配置和主机地址，以便重新打开日记。内置 OCR 数据也能在本地服务上断网使用。

```sh
node tools/serve.cjs
```

访问 [127.0.0.1:8083](http://127.0.0.1:8083/?lang=zh). 按 **?** 查看帮助，顶部可以切换中英文。

目录跟踪建议使用桌面版 Chromium 系浏览器。其他浏览器仍可使用基础日记功能。若要测试实际 OCR 和模拟单帧截图，请先启动上方本机服务，在运行下方浏览器测试命令时设置 `TEST_URL=http://127.0.0.1:8083/`。测试使用临时浏览器环境和虚构数据。

## 测试与贡献

测试需要 Node.js 22 或更新版本。浏览器测试使用 Playwright Core，默认选择 Chromium。可设置 `BROWSER=firefox` 或 `BROWSER=webkit` 选择其他内核，用 `BROWSER_PATH` 指向对应的 Playwright 浏览器。

```sh
node --test tests/*.test.cjs
npm install --no-save --package-lock=false playwright-core
CHROME=/path/to/chromium node tests/browser.cjs
```

在 HTTP 模式的浏览器测试命令前加 `RETRY_OCR=1`，可模拟引擎首次启动失败，验证重试后能否用本地引擎识别截图。安装了简体中文字体时还可以加 `CHECK_CJK=1` 检验中文识别结果。

欢迎提交可复现的问题。请提供虚构的最小示例、浏览器版本和预期行为，避免将真实私密文件上传到 Issue 或 PR。

## 许可证

[MIT](LICENSE) · 通过 Fontsource 获取的本地字体 · [jetbrains-mono](assets/jetbrains-mono-LICENSE.txt) · [lora](assets/lora-LICENSE.txt) · [manrope](assets/manrope-LICENSE.txt)

[Tesseract.js Core & language data](vendor/ocr/NOTICES.txt) · [Apache 2.0](vendor/ocr/tesseract-LICENSE.txt) · [Training data license](vendor/ocr/data-LICENSE.txt)
