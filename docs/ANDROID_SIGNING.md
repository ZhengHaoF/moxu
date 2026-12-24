# 墨续 · Android 正式签名说明

本文档用于在本机或**另一台电脑**上构建正式签名版 Android 包。

**安全约定**：keystore、密钥口令、本地签名配置均不提交到 Git。本文档可提交，不包含明文口令。

## 1. 文件清单

| 文件 | 是否提交 Git | 说明 |
| --- | --- | --- |
| `signing/moxu-release.jks` | ❌ 不提交 | 正式签名密钥库（根目录 `.gitignore` 忽略 `signing/`） |
| `signing/signing.local.md` | ❌ 不提交 | 别名、口令、指纹、生成命令等私密记录 |
| `src-tauri/gen/android/keystore.properties` | ❌ 不提交 | 本地 Gradle 签名配置（`gen/android/.gitignore` 已忽略） |
| `src-tauri/gen/android/app/build.gradle.kts` | ✅ 提交 | 已接入 `signingConfigs.create("release")`，release 构建自动签名 |
| `docs/ANDROID_SIGNING.md` | ✅ 提交 | 本文档 |

## 2. 证书信息（可公开，用于核对签名一致性）

- 别名：`moxu-release`
- 算法：RSA 2048 / SHA256withRSA，有效期 10000 天（2026-12-24 起）
- 证书 DN：`CN=MoXu, OU=MoXu, O=MoXu, L=Unknown, ST=Unknown, C=CN`
- SHA1：`49:51:68:2A:3E:B0:A4:7D:6B:56:1E:07:4E:8A:B7:12:B9:1C:03:CF`
- SHA256：`72:AC:CD:58:C1:E5:1B:9E:18:CB:80:3F:2D:65:08:51:2E:DB:30:1E:8B:BC:06:92:5A:8C:0C:E8:6D:D1:16:9E`

## 3. 当前电脑的配置

已生成并配置完成，直接构建即可：

```powershell
pnpm tauri android build --target aarch64 --apk --split-per-abi
# 或输出 AAB 用于应用商店：
pnpm tauri android build --target aarch64 --aab --split-per-abi
```

`--target aarch64` 只构建 arm64-v8a 的 Rust 库，`--split-per-abi` 输出按 ABI 拆分的 APK：
`src-tauri/gen/android/app/build/outputs/apk/arm64/release/app-arm64-release.apk`（内部仅含 `lib/arm64-v8a/libmoxu_lib.so`）。
不带 `--split-per-abi` 时产物为 `outputs/apk/universal/release/app-universal-release.apk`。

## 4. 另一台电脑的迁移步骤

1. 拉取最新代码（包含本文档和已改好的 `build.gradle.kts`）：
   ```powershell
   git pull
   ```
2. 从本机**安全拷贝整个 `signing/` 目录**到另一台电脑的项目根目录下，保持相对路径不变：
   ```
   <项目根>/signing/moxu-release.jks
   <项目根>/signing/signing.local.md   ← 口令记在这里，切勿提交或明文发到群里
   ```
   推荐离线 U 盘 / 密码管理器 / 加密压缩包传输，不要通过公开的网盘或聊天记录明文传递。
3. 在另一台电脑创建 `src-tauri/gen/android/keystore.properties`（该文件已被 gitignore 忽略），内容按 `signing/signing.local.md` 填写：
   ```properties
   password=<见 signing/signing.local.md>
   keyAlias=moxu-release
   storeFile=../../../../signing/moxu-release.jks
   ```
   `storeFile` 为相对 `src-tauri/gen/android/app/` 的路径；也可用 keystore 的绝对路径。
4. 准备 Android 构建环境：JDK 17、Android SDK（含 platform / build-tools）、NDK、Rust Android target：
   ```powershell
   rustup target add aarch64-linux-android
   ```
   Android SDK / NDK 路径写入 `src-tauri/gen/android/local.properties`（同样已被忽略），或设置 `ANDROID_HOME` / `ANDROID_NDK_HOME` 环境变量。
5. 构建并验证签名：
   ```powershell
   pnpm tauri android build --target aarch64 --apk --split-per-abi
   # 核对 APK 的签名指纹是否与上文 SHA256 一致
   & "$env:ANDROID_HOME\build-tools\<版本，如 37.0.0>\apksigner.bat" verify --print-certs `
     src-tauri/gen/android/app/build/outputs/apk/arm64/release/app-arm64-release.apk
   ```
   也可用 `keytool -list -v -keystore signing/moxu-release.jks -alias moxu-release` 查看证书指纹。

## 5. 注意事项

- **绝对不要重新生成 keystore**：同一个包名 `com.moxu.app` 更新安装时，签名证书必须与旧版一致，否则系统会拒绝覆盖安装（INSTALL_FAILED_UPDATE_INCOMPATIBLE）。
- **务必备份**：keystore 和 `signing/signing.local.md` 丢失后无法恢复，也无法给已安装用户推送正式更新；建议至少保留两份离线备份。
- 发布新版本时记得同步提升 `src-tauri/tauri.conf.json` 的 `version`（以及需要时的 `tauri.android.versionCode` / `tauri.properties`）。
- 如执行 `tauri android init` 重建了 Android 工程，`app/build.gradle.kts` 中的签名配置可能被覆盖，需按第 1 节确认 `signingConfigs` 与 `release` 的 `signingConfig` 仍然存在。
