// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri_plugin_shell::ShellExt;
use tauri::Manager;
use std::path::PathBuf;

#[tauri::command]
async fn start_backend(app: tauri::AppHandle) -> Result<(), String> {
    let shell = app.shell();

    // Get the sidecar binary path
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|e| e.to_string())?;

    let sidecar: PathBuf = resource_dir
        .join("binaries")
        .join("seedance-backend-aarch64-apple-darwin");

    // Start the backend process
    let _child = shell
        .command(&sidecar)
        .args(["--port", "8000"])
        .spawn()
        .map_err(|e| e.to_string())?;

    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|_app| {
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![start_backend])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
