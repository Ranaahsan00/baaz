use std::path::Path;

fn main() {
    // The extension is embedded in the app. Build it first with `npm run build`
    // in /extension; an empty folder only leaves the "save extension" step out.
    let extension = Path::new("../../extension/dist/chrome");
    if !extension.exists() {
        std::fs::create_dir_all(extension).expect("create extension/dist/chrome");
    }
    println!("cargo:rerun-if-changed=../../extension/dist/chrome");

    // Where updates and help live. GitHub's build machines know the repository
    // by themselves; for builds at home it comes from brand/product.json.
    let product = std::fs::read_to_string("../../brand/product.json").expect("brand/product.json");
    let product: serde_json::Value = serde_json::from_str(&product).expect("valid brand/product.json");
    for (name, env, key) in [("BAAZ_REPO", "GITHUB_REPOSITORY", "repo"), ("BAAZ_SITE", "BAAZ_SITE", "site")] {
        let written = product[key].as_str().unwrap_or("").to_string();
        let value = std::env::var(env).ok().filter(|v| !v.is_empty()).unwrap_or(written);
        println!("cargo:rustc-env={name}={}", value.trim_end_matches('/'));
        println!("cargo:rerun-if-env-changed={env}");
    }
    println!("cargo:rerun-if-changed=../../brand/product.json");

    tauri_build::build();
}
