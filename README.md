# 墨续 · 小说写作工具

基于 Tauri v2 的安卓优先小说写作工具：以章节编辑器为核心，AI 流式草稿作为辅助，「正文永远只有你接受后才写入」。

当前为 MVP 正式开发版，前端已迁移为 React 19 + Vite + Zustand，Tab 控件使用 Liquid Glass 官方组件。

## 目录结构

```
index.html              # 应用外壳（Vite 入口，仅挂载 #root）
src/
  main.jsx / App.jsx    # React 入口与页面/浮层编排
  api/index.js          # invoke / Channel 命令封装
  store/                # appStore（业务状态与动作）+ uiStore（弹窗 / toast）
  hooks/                # useAutoFocus
  features/             # home（小说/设置）· chapter（章节/AI 草稿/抽屉）· library（设定库）· settings（设置面板）
  components/ui/        # DialogHost（可拖拽通用弹窗）、ChipGroup、SettingRow、Icons、ToastView
  components/dialogs/   # 小说 / 章节 / 设定 / 设置各类弹窗
  components/liquid-glass/  # Liquid Glass 官方组件（React，MIT）
  liquid.css            # Tailwind utilities（仅服务 Liquid Glass）
  style.css             # 宣纸 + 墨色 + 朱砂 / 黛青 样式
  utils.js              # 工具函数
src-tauri/
  src/
    lib.rs              # Tauri 启动、AppState（SQLite 连接、HTTP 客户端、流取消表）
    db.rs               # SQLite schema、示例数据、全部 CRUD / 导出
    context.rs          # 上下文组装器：设定 + 前情 + 正文 → system / user prompt
    llm.rs              # OpenAI 兼容流式客户端（reqwest + SSE 解析）
    commands.rs         # #[tauri::command] 命令层
    models.rs           # 前后端共享数据结构
    rp.rs               # 角色扮演提示词、上下文裁剪与角色卡解析
  gen/android/          # 由 tauri android init 生成的安卓工程
site/                   # 正式发布页（GitHub Pages）
```

## 数据

- SQLite 位置：Tauri `app_data_dir` 下的 `moxu.db`（Windows：`%APPDATA%\com.moxu.app\moxu.db`；安卓：应用私有目录）。
- 首次启动自动建表并写入《雪满弓刀》示例项目（5 章、4 个设定分类、6 条设定）。
- 导出文件写入同目录的 `exports/`，数据库备份写入 `backups/`。
- **API Key 不暴露给 JS**：`get_app_settings` 只返回 `apiKeySet` 与掩码 `apiKeyMasked`；原始密钥只保存在 SQLite 中，仅 Rust 侧发起请求时读取。

## 测试模型（xing4.1-preview）

`dev.local.json`（已 gitignore，不提交）保存本地测试用的模型配置：

```json
{ "baseUrl": "http://magpie.infocloud.top", "apiKey": "...", "model": "api-maas-teleai-com/xing4.1-preview" }
```

`src-tauri/build.rs` 只在非 release 构建时把它嵌入二进制（`MOXU_DEV_CONFIG`），首次启动数据库无模型配置时自动写入 `app_settings`。release 构建不会携带任何测试密钥；用户可在「更多」页自行配置接口地址 / API Key / 模型名，或重新打包时用 `AI_STORE_DEV_CONFIG` 之类的环境变量替换构建脚本来源。

接口按 OpenAI 兼容协议请求：`POST {baseUrl}/chat/completions`，`stream: true`，解析 SSE 的 `choices[0].delta.content`（`reasoning_content` 只用于把状态提示切换为「思考中…」）。

## 已实现功能

- **首页「我的小说 / 设置」**：顶部 Liquid Glass Tabs 切换；「小说」为所有小说卡片列表（封面色块、书名、作者、章数 / 字数、状态），点卡片进入小说，右上角「＋ 新建」；卡片「⋯」可编辑书名/作者或删除整本小说（连带章节与设定）。「设置」收纳模型配置（单弹窗）、上下文自动带入、章节摘要自动生成、导出 Markdown / TXT、数据库备份。从小说内返回：底部导航「主页」。
- **章节**：正文段落渲染 / 点击选中段落 / 选中后的动作面板（续写、扩写、润色、改写、问一句）；✎ 编辑模式（原生 textarea，自动增高，600ms 防抖存库）；空章节引导开始写；底部输入栏可写补充指令（关键词识别动作，默认续写）；流式草稿面板带上下文预览（已带入上下文）、重试、丢弃、接受并入正文；接受规则与 demo 一致（润色/改写替换原段，续写/扩写插入选中段后）；问一句不写入正文。
- **目录抽屉**：顶部 Liquid Glass「返回」按钮；作品信息、真实章节列表、切换章节、新建章节（顶部链接与列表底部虚线按钮均可）。
- **设定库**：分类 Tab 可新增（右侧＋）与长按删除；内置「角色」「文风」两个分类不可删除。设定卡片可新建（列表底部虚线按钮，默认当前分类）/ 编辑 / 删除；全部落库。
- **文风（每个小说独立）**：设定库「文风」Tab 列出当前小说自己的文风卡片（新建小说自动预置 5 套默认文风，描述即写作要求）；点击卡片设为「当前文风」，点「编辑」可改名/改说明/删除（删除或移类当前文风会自动改选其它文风）。生成草稿时把当前文风的名称与说明写入 system prompt。
- **大纲（各章梗概）**：按章节列出每章梗概（存于 `chapters.outline`，登录库字段名沿用 `outline`）。点击章节可编辑梗概（一段话写本章会发生什么，上限 4000 字）；空章节写好梗概后可「按梗概写正文」，已有正文可「从正文生成梗概」（AI 流式生成一段 80～160 字梗概，预览后替换 / 追加 / 放弃）。写作时梗概作为「本章梗概」注入 `续写 / 扩写 / 问一句` 的上下文，`润色 / 改写` 不使用。全书级大纲暂无。
- **底部导航**：项目内为章节 / 设定 / 大纲三个 Liquid Glass Tab。

## 开发与构建

包管理器：**pnpm**（依赖锁定在 `pnpm-lock.yaml`；`pnpm-workspace.yaml` 里 `allowBuilds` 放行了 esbuild 的 postinstall）。

```bash
pnpm install
pnpm dev          # 仅前端（浏览器 non-Tauri 下 invoke 不可用）
pnpm tauri dev    # 桌面端开发运行
pnpm build        # 前端生产构建
cd src-tauri && cargo test   # Rust 单元测试（db / context）
```

## 发布页

- 线上地址：https://zhenghaof.github.io/moxu/
- 静态源文件：`site/`
- 自动部署：`.github/workflows/pages.yml`
- Android 下载：GitHub Releases 中的 `moxu-arm64-v8a-release-signed.apk`

发布页采用浅色「创作工作台」视觉，设计变量集中在 `site/styles.css`，后续 PC 版界面适配可复用同一套颜色、字体、间距与圆角规范。

Android（本机环境示例，需要 Android SDK + NDK + JDK 17）：

```bash
export ANDROID_HOME="C:/Users/<you>/AppData/Local/Android/Sdk"
export NDK_HOME="C:/Users/<you>/AppData/Local/Android/Sdk/ndk/27.0.12077973"
export ANDROID_NDK_HOME="$NDK_HOME"
export JAVA_HOME="C:/Program Files/Java/jdk-17"

rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
pnpm tauri android init --ci          # 已生成，无需重复执行
pnpm tauri android build --debug --apk --target aarch64
# 产物：src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

> 说明：debug APK 内嵌了 `dev.local.json` 的测试模型配置；给他人或上架请用 release 构建（不会嵌入），并在设置页手动填写模型。
