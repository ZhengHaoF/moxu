fn main() {
    // Embed a local-only dev config (gitignored) for debug builds so the
    // Android/desktop dev app can talk to the test model without the key
    // ever being committed to the repository.
    println!("cargo:rerun-if-changed=../dev.local.json");
    if std::env::var("PROFILE").unwrap_or_default() != "release" {
        if let Ok(content) = std::fs::read_to_string("../dev.local.json") {
            let compact = content.replace(['\n', '\r'], " ");
            println!("cargo:rustc-env=MOXU_DEV_CONFIG={compact}");
        }
    }
    tauri_build::build()
}
