mod commands;
mod context;
mod db;
mod llm;
mod models;
mod rp;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use rusqlite::Connection;
use tauri::Manager;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub db_path: PathBuf,
    pub http: reqwest::Client,
    pub streams: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db_path = dir.join("moxu.db");
            let conn = db::open_and_init(&db_path)?;
            let http = reqwest::Client::builder()
                .connect_timeout(std::time::Duration::from_secs(15))
                .build()?;
            app.manage(AppState {
                db: Mutex::new(conn),
                db_path,
                http,
                streams: Mutex::new(HashMap::new()),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_projects,
            commands::create_project,
            commands::update_project,
            commands::delete_project,
            commands::set_project_style,
            commands::get_overview,
            commands::get_chapter,
            commands::save_chapter_content,
            commands::create_chapter,
            commands::delete_chapter,
            commands::update_chapter_meta,
            commands::stream_chapter_outline,
            commands::get_system_prompt,
            commands::set_system_prompt,
            commands::get_gen_words,
            commands::set_gen_words,
            commands::list_setting_types,
            commands::add_setting_type,
            commands::delete_setting_type,
            commands::list_setting_items,
            commands::add_setting_item,
            commands::update_setting_item,
            commands::delete_setting_item,
            commands::get_app_settings,
            commands::list_models,
            commands::test_model,
            commands::set_app_setting,
            commands::export_book,
            commands::backup_db,
            commands::stream_draft,
            commands::cancel_stream,
            commands::list_rp_characters,
            commands::get_rp_character,
            commands::create_rp_character,
            commands::update_rp_character,
            commands::delete_rp_character,
            commands::get_rp_persona,
            commands::update_rp_persona,
            commands::list_rp_sessions,
            commands::create_rp_session,
            commands::rename_rp_session,
            commands::set_rp_session_settings,
            commands::delete_rp_session,
            commands::list_rp_messages,
            commands::edit_rp_message,
            commands::delete_rp_message,
            commands::set_rp_swipe,
            commands::rp_stream_reply,
            commands::rp_generate_character,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
