use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::ipc::Channel;
use tauri::State;

use crate::context;
use crate::db;
use crate::llm;
use crate::models::*;
use crate::AppState;

/* ---------- projects ---------- */

#[tauri::command]
pub fn list_projects(state: State<'_, AppState>) -> Result<Vec<ProjectSummary>, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::list_projects(&conn)
}

#[tauri::command]
pub fn create_project(
    state: State<'_, AppState>,
    title: String,
    author: String,
) -> Result<Project, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::create_project(&conn, &title, &author)
}

#[tauri::command]
pub fn update_project(
    state: State<'_, AppState>,
    project_id: i64,
    title: String,
    author: String,
) -> Result<Project, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::update_project(&conn, project_id, &title, &author)
}

#[tauri::command]
pub fn delete_project(state: State<'_, AppState>, project_id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::delete_project(&conn, project_id)
}

#[tauri::command]
pub fn set_project_style(
    state: State<'_, AppState>,
    project_id: i64,
    style_preset: String,
) -> Result<Project, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::set_project_style(&conn, project_id, &style_preset)
}

/* ---------- chapters ---------- */

#[tauri::command]
pub fn get_overview(state: State<'_, AppState>, project_id: i64) -> Result<Overview, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::get_overview(&conn, project_id)
}

#[tauri::command]
pub fn get_chapter(state: State<'_, AppState>, chapter_id: i64) -> Result<Chapter, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::get_chapter(&conn, chapter_id)
}

#[tauri::command]
pub fn save_chapter_content(
    state: State<'_, AppState>,
    chapter_id: i64,
    content: String,
) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::save_chapter_content(&conn, chapter_id, &content)
}

#[tauri::command]
pub fn create_chapter(
    state: State<'_, AppState>,
    project_id: i64,
    title: String,
) -> Result<Chapter, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::create_chapter(&conn, project_id, &title)
}

/* ---------- setting types ---------- */

#[tauri::command]
pub fn update_chapter_meta(
    state: State<'_, AppState>,
    id: i64,
    title: String,
    outline: String,
    status: String,
) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::update_chapter_meta(&conn, id, &title, &outline, &status)
}

#[tauri::command]
pub fn delete_chapter(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::delete_chapter(&conn, id)
}

#[tauri::command]
pub fn get_system_prompt(state: State<'_, AppState>, project_id: i64) -> Result<String, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::get_system_prompt(&conn, project_id)
}

#[tauri::command]
pub fn set_system_prompt(
    state: State<'_, AppState>,
    project_id: i64,
    content: String,
) -> Result<String, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::set_system_prompt(&conn, project_id, &content)?;
    db::get_system_prompt(&conn, project_id)
}

#[tauri::command]
pub fn get_gen_words(state: State<'_, AppState>, project_id: i64) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::get_gen_words(&conn, project_id)
}

/// Save how many words one AI generation should target (100–1500, per novel).
#[tauri::command]
pub fn set_gen_words(state: State<'_, AppState>, project_id: i64, words: i64) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::set_gen_words(&conn, project_id, words)
}

#[tauri::command]
pub fn list_setting_types(state: State<'_, AppState>) -> Result<Vec<SettingType>, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::list_setting_types(&conn)
}

#[tauri::command]
pub fn add_setting_type(state: State<'_, AppState>, label: String) -> Result<SettingType, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::add_setting_type(&conn, &label)
}

#[tauri::command]
pub fn delete_setting_type(state: State<'_, AppState>, key: String) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::delete_setting_type(&conn, &key)
}

/* ---------- setting items ---------- */

#[tauri::command]
pub fn list_setting_items(state: State<'_, AppState>, project_id: i64) -> Result<Vec<SettingItem>, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::list_setting_items(&conn, project_id)
}

#[tauri::command]
pub fn add_setting_item(
    state: State<'_, AppState>,
    project_id: i64,
    type_key: String,
    name: String,
    description: String,
) -> Result<SettingItem, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::add_setting_item(&conn, project_id, &type_key, &name, &description)
}

#[tauri::command]
pub fn update_setting_item(
    state: State<'_, AppState>,
    id: i64,
    type_key: String,
    name: String,
    description: String,
) -> Result<SettingItem, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::update_setting_item(&conn, id, &type_key, &name, &description)
}

#[tauri::command]
pub fn delete_setting_item(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::delete_setting_item(&conn, id)
}

/* ---------- app settings ---------- */

#[tauri::command]
pub fn get_app_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::load_app_settings(&conn)
}

#[tauri::command]
pub async fn list_models(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    let (base_url, api_key) = {
        let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
        (
            db::raw_setting(&conn, "llm_base_url").unwrap_or_default(),
            db::raw_setting(&conn, "llm_api_key").unwrap_or_default(),
        )
    };
    if base_url.trim().is_empty() {
        return Err("请先填写接口地址".into());
    }
    llm::fetch_models(&state.http, &base_url, &api_key).await
}

/// Test the currently typed endpoint / key / model from the config dialog.
/// An empty `api_key` falls back to the saved key, matching the dialog's
/// "留空则保持当前 Key 不变" behaviour.
#[tauri::command]
pub async fn test_model(
    state: State<'_, AppState>,
    base_url: String,
    api_key: String,
    model: String,
    thinking: String,
) -> Result<String, String> {
    let bu = base_url.trim().to_string();
    if bu.is_empty() {
        return Err("请先填写接口地址".into());
    }
    let md = model.trim().to_string();
    if md.is_empty() {
        return Err("请先填写或选择默认模型".into());
    }
    let key = if api_key.trim().is_empty() {
        let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
        db::raw_setting(&conn, "llm_api_key").unwrap_or_default()
    } else {
        api_key.trim().to_string()
    };
    let started = std::time::Instant::now();
    llm::test_model(&state.http, &bu, &key, &md, &thinking).await?;
    Ok(format!("{} ms", started.elapsed().as_millis()))
}

#[tauri::command]
pub fn set_app_setting(
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<AppSettings, String> {
    let allowed = [
        "llm_base_url",
        "llm_api_key",
        "llm_model",
        "llm_temperature",
        "llm_max_tokens",
        "llm_thinking",
        "style_preset",
        "auto_context",
        "auto_summary",
    ];
    if !allowed.contains(&key.as_str()) {
        return Err("未知设置项".into());
    }
    let value = value.trim().to_string();
    match key.as_str() {
        "llm_temperature" => {
            let t: f64 = value.parse().map_err(|_| "温度需为 0~2 的数字".to_string())?;
            if !(0.0..=2.0).contains(&t) {
                return Err("温度需在 0~2 之间".into());
            }
        }
        "llm_max_tokens" => {
            let n: u32 = value.parse().map_err(|_| "最大输出需为整数".to_string())?;
            if !(64..=32768).contains(&n) {
                return Err("最大输出需在 64~32768 之间".into());
            }
        }
        "llm_thinking" => {
            let mode = value.trim().to_ascii_lowercase();
            if !matches!(mode.as_str(), "" | "auto" | "off" | "low" | "medium" | "high") {
                return Err("思考模式无效".into());
            }
        }
        "auto_context" | "auto_summary" => {
            if value != "0" && value != "1" {
                return Err("开关值无效".into());
            }
        }
        "llm_api_key" => {
            if value.contains('•') || value.contains('*') || value.contains('…') {
                return Err("请粘贴完整的 API Key，不要填写掩码".into());
            }
            if value.chars().count() < 12 {
                return Err("API Key 长度过短，请检查是否粘贴完整".into());
            }
        }
        _ => {}
    }
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::set_app_setting(&conn, &key, &value)?;
    db::load_app_settings(&conn)
}

/* ---------- export / backup ---------- */

fn timestamp_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

#[tauri::command]
pub fn export_book(
    state: State<'_, AppState>,
    project_id: i64,
    format: String,
) -> Result<String, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    let (content, title) = db::export_book(&conn, project_id, &format)?;
    let dir = state
        .db_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join("exports");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建导出目录失败：{e}"))?;
    let ext = if format == "txt" { "txt" } else { "md" };
    let safe_title: String = title
        .chars()
        .filter(|c| !matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect();
    let path = dir.join(format!("{safe_title}-{}.{ext}", timestamp_ms()));
    std::fs::write(&path, content.as_bytes()).map_err(|e| format!("写入失败：{e}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn backup_db(state: State<'_, AppState>) -> Result<String, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
    let dir = state
        .db_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join("backups");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建备份目录失败：{e}"))?;
    let path = dir.join(format!("moxu-backup-{}.db", timestamp_ms()));
    std::fs::copy(&state.db_path, &path).map_err(|e| format!("备份失败：{e}"))?;
    Ok(path.to_string_lossy().to_string())
}

/* ---------- streaming draft ---------- */

/// Write a chapter synopsis (章节梗概) for an already written chapter.
/// Shares the stream registry/cancel machinery with `stream_draft`, but never
/// touches chapter content — the frontend previews the result and writes it to
/// `chapters.outline` only after the author confirms.
#[tauri::command]
pub async fn stream_chapter_outline(
    state: State<'_, AppState>,
    request_id: String,
    chapter_id: i64,
    on_event: Channel<StreamEvent>,
) -> Result<(), String> {
    if request_id.trim().is_empty() {
        return Err("缺少请求编号".into());
    }
    let (system, user, base_url, api_key, model, temperature, max_tokens, thinking) = {
        let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
        let chapter = db::get_chapter(&conn, chapter_id)?;
        if chapter.content.trim().is_empty() {
            return Err("本章还没有正文，无法生成章节梗概".into());
        }
        let overview = db::get_overview(&conn, chapter.project_id)?;
        let app = db::load_app_settings(&conn)?;
        let base_url = db::raw_setting(&conn, "llm_base_url").unwrap_or_default();
        let api_key = db::raw_setting(&conn, "llm_api_key").unwrap_or_default();
        let model = db::raw_setting(&conn, "llm_model").unwrap_or_default();
        let system = format!(
            "你是一位中文小说编辑，负责为已完稿章节写「章节梗概」，供作者回看，也供 AI 写正文时作为依据。长篇小说名为《{}》。\n\n任务要求：\n1. 用一段连贯的话概括本章：谁、想要什么、遇到了什么、发生了什么转折、结果如何、结尾留下什么钩子。\n2. 写清因果与主线，不要按时间顺序逐场景复述；不摘抄对话，不引用原文句子；非关键的时间、地点、道具细节可以省略，人物名保留。\n3. 只写正文里已经发生的事，不续写、不猜测、不评价。\n4. 篇幅约 80～160 字，只输出这一段梗概，不要分点、不要分段、不要标题、不要 Markdown 标记，也不要「以下是梗概」之类的开场白。",
            overview.project.title
        );
        let user = format!(
            "【章节】第{}章 {}\n\n【已有正文】\n{}\n\n【任务】用一段 80～160 字的话概括本章梗概，聚焦主线、转折与结尾钩子，不要分点、不要抄对话。",
            chapter.idx,
            chapter.title,
            chapter.content.trim()
        );
        (
            system,
            user,
            base_url,
            api_key,
            model,
            // Synopsis extraction should stay faithful; keep it cooler than prose drafting.
            app.llm_temperature.min(0.5),
            app.llm_max_tokens.max(512),
            app.llm_thinking,
        )
    };

    if api_key.trim().is_empty() || model.trim().is_empty() || base_url.trim().is_empty() {
        return Err("还没有配置模型接口。请先到「设置 → 模型配置」填写接口地址、API Key 和默认模型。".into());
    }

    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut streams = state
            .streams
            .lock()
            .map_err(|_| "流状态被占用".to_string())?;
        streams.insert(request_id.clone(), cancel.clone());
    }

    llm::stream_chat(
        &state.http,
        &base_url,
        &api_key,
        &model,
        &system,
        &user,
        Some(temperature),
        max_tokens,
        &thinking,
        cancel,
        &on_event,
    )
    .await;

    if let Ok(mut streams) = state.streams.lock() {
        streams.remove(&request_id);
    }
    Ok(())
}

#[tauri::command]
pub async fn stream_draft(
    state: State<'_, AppState>,
    req: DraftRequest,
    on_event: Channel<StreamEvent>,
) -> Result<(), String> {
    // Read everything we need from SQLite before releasing the lock (the
    // guard must not be held across `.await`).
    let (built, base_url, api_key, model, temperature, max_tokens, thinking) = {
        let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
        let chapter = db::get_chapter(&conn, req.chapter_id)?;
        let overview = db::get_overview(&conn, chapter.project_id)?;
        let types = db::list_setting_types(&conn)?;
        let items = db::list_setting_items(&conn, chapter.project_id)?;
        let mut app = db::load_app_settings(&conn)?;
        // The active writing style belongs to the novel: use its selected 文风 card
        // (name + style instructions) instead of the legacy global preset.
        let active_style = overview.project.style_preset.trim().to_string();
        if !active_style.is_empty() {
            let detail = items
                .iter()
                .find(|i| i.type_key == "style" && i.name == active_style)
                .map(|i| i.description.trim().to_string())
                .filter(|d| !d.is_empty() && d != "（暂无描述）");
            app.style_preset = match detail {
                Some(d) => format!("{active_style}（{d}）"),
                None => active_style,
            };
        } else {
            app.style_preset.clear();
        }
        let base_url = db::raw_setting(&conn, "llm_base_url").unwrap_or_default();
        let api_key = db::raw_setting(&conn, "llm_api_key").unwrap_or_default();
        let model = db::raw_setting(&conn, "llm_model").unwrap_or_default();
        let prev = overview
            .chapters
            .iter()
            .find(|c| c.idx == chapter.idx - 1)
            .cloned();
        let para_index = req.para_index.filter(|i| *i >= 0).map(|i| i as usize);
        let custom_prompt = db::get_system_prompt(&conn, chapter.project_id).unwrap_or_default();
        let built = context::build(
            &overview.project,
            &chapter,
            prev.as_ref(),
            &types,
            &items,
            &app,
            &req.action,
            para_index,
            req.instruction.as_deref(),
            &custom_prompt,
        );
        (
            built,
            base_url,
            api_key,
            model,
            app.llm_temperature,
            app.llm_max_tokens.max(64),
            app.llm_thinking.clone(),
        )
    };

    if api_key.trim().is_empty() || model.trim().is_empty() || base_url.trim().is_empty() {
        let _ = on_event.send(StreamEvent::Error {
            message: "还没有配置模型接口。请到「更多」里填写接口地址、API Key 和默认模型。".into(),
        });
        return Ok(());
    }

    let _ = on_event.send(StreamEvent::Context {
        items: built.items.clone(),
    });

    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut streams = state
            .streams
            .lock()
            .map_err(|_| "流状态被占用".to_string())?;
        streams.insert(req.request_id.clone(), cancel.clone());
    }

    llm::stream_chat(
        &state.http,
        &base_url,
        &api_key,
        &model,
        &built.system,
        &built.user,
        Some(temperature),
        max_tokens,
        &thinking,
        cancel,
        &on_event,
    )
    .await;

    if let Ok(mut streams) = state.streams.lock() {
        streams.remove(&req.request_id);
    }
    Ok(())
}

#[tauri::command]
pub fn cancel_stream(state: State<'_, AppState>, request_id: String) {
    if let Ok(streams) = state.streams.lock() {
        if let Some(flag) = streams.get(&request_id) {
            flag.store(true, Ordering::Relaxed);
        }
    }
}

/* ---------- role-play ---------- */

#[tauri::command]
pub fn list_rp_characters(state: State<'_, AppState>) -> Result<Vec<RpCharacter>, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::list_rp_characters(&conn)
}

#[tauri::command]
pub fn get_rp_character(state: State<'_, AppState>, id: i64) -> Result<RpCharacter, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::get_rp_character(&conn, id)
}

#[tauri::command]
pub fn create_rp_character(
    state: State<'_, AppState>,
    input: RpCharacterInput,
) -> Result<RpCharacter, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::create_rp_character(&conn, &input)
}

#[tauri::command]
pub fn update_rp_character(
    state: State<'_, AppState>,
    id: i64,
    input: RpCharacterInput,
) -> Result<RpCharacter, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::update_rp_character(&conn, id, &input)
}

#[tauri::command]
pub fn delete_rp_character(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::delete_rp_character(&conn, id)
}

#[tauri::command]
pub fn get_rp_persona(state: State<'_, AppState>) -> Result<RpPersona, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::get_rp_persona(&conn)
}

#[tauri::command]
pub fn update_rp_persona(
    state: State<'_, AppState>,
    name: String,
    description: String,
) -> Result<RpPersona, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::update_rp_persona(&conn, &name, &description)
}

#[tauri::command]
pub fn list_rp_sessions(
    state: State<'_, AppState>,
    character_id: Option<i64>,
) -> Result<Vec<RpSession>, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::list_rp_sessions(&conn, character_id)
}

#[tauri::command]
pub fn create_rp_session(
    state: State<'_, AppState>,
    character_id: i64,
    mode: String,
    settings: Option<RpSessionSettings>,
) -> Result<RpSession, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::create_rp_session(&conn, character_id, &mode, settings, None)
}

#[tauri::command]
pub fn rename_rp_session(
    state: State<'_, AppState>,
    id: i64,
    title: String,
) -> Result<RpSession, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::rename_rp_session(&conn, id, &title)
}

#[tauri::command]
pub fn set_rp_session_settings(
    state: State<'_, AppState>,
    id: i64,
    settings: RpSessionSettings,
) -> Result<RpSession, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::set_rp_session_settings(&conn, id, &settings)
}

#[tauri::command]
pub fn delete_rp_session(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::delete_rp_session(&conn, id)
}

#[tauri::command]
pub fn list_rp_messages(
    state: State<'_, AppState>,
    session_id: i64,
    limit: Option<i64>,
) -> Result<Vec<RpMessage>, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::list_rp_messages(&conn, session_id, limit)
}

#[tauri::command]
pub fn edit_rp_message(
    state: State<'_, AppState>,
    id: i64,
    content: String,
) -> Result<RpMessage, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::update_rp_message(&conn, id, &content)
}

#[tauri::command]
pub fn delete_rp_message(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::delete_rp_message(&conn, id)
}

#[tauri::command]
pub fn set_rp_swipe(
    state: State<'_, AppState>,
    id: i64,
    index: i64,
) -> Result<RpMessage, String> {
    let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
    db::set_rp_swipe(&conn, id, index)
}

struct RpPrepared {
    prompt: crate::rp::RpPrompt,
    base_url: String,
    api_key: String,
    model: String,
    temperature: f64,
    max_tokens: u32,
    thinking: String,
    target_message_id: Option<i64>,
    session_id: i64,
    speaker: String,
}

/// Role-play reply: `action = "send"` adds the user's message and streams a
/// new reply; `action = "regenerate"` streams another swipe for the latest
/// assistant message. Messages are only written after a complete reply.
#[tauri::command]
pub async fn rp_stream_reply(
    state: State<'_, AppState>,
    req: RpReplyRequest,
    on_event: Channel<StreamEvent>,
) -> Result<(), String> {
    if req.request_id.trim().is_empty() {
        return Err("缺少请求编号".into());
    }

    let prepared = {
        let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
        let session = db::get_rp_session(&conn, req.session_id)?;
        let character = db::get_rp_character(&conn, session.character_id)?;
        let persona = db::get_rp_persona(&conn)?;
        let base_url = db::raw_setting(&conn, "llm_base_url").unwrap_or_default();
        let api_key = db::raw_setting(&conn, "llm_api_key").unwrap_or_default();
        let model = db::raw_setting(&conn, "llm_model").unwrap_or_default();
        if api_key.trim().is_empty() || model.trim().is_empty() || base_url.trim().is_empty() {
            return Err(
                "还没有配置模型接口。请到「设置 → 模型配置」填写接口地址、API Key 和默认模型。"
                    .into(),
            );
        }
        let thinking = db::raw_setting(&conn, "llm_thinking").unwrap_or_default();

        let mut target_message_id: Option<i64> = None;
        match req.action.as_str() {
            "send" => {
                let content = req.content.clone().unwrap_or_default();
                if content.trim().is_empty() {
                    return Err("消息不能为空".into());
                }
                db::add_rp_user_message(&conn, session.id, &content, &persona.name)?;
            }
            "regenerate" => {
                let mid = req
                    .message_id
                    .ok_or_else(|| "缺少要重新生成的消息".to_string())?;
                let history = db::list_rp_messages(&conn, session.id, None)?;
                let last = history
                    .last()
                    .ok_or_else(|| "没有可重新生成的消息".to_string())?;
                if last.id != mid {
                    return Err("只能重新生成最新的一条回复".into());
                }
                if last.role != "assistant" {
                    return Err("只能重新生成角色回复".into());
                }
                if !history.iter().any(|m| m.role == "user") {
                    return Err("开场白不能重新生成，请直接编辑或发送消息".into());
                }
                target_message_id = Some(mid);
            }
            _ => return Err("未知操作".into()),
        }

        let mut messages = db::list_rp_messages(&conn, session.id, None)?;
        if let Some(mid) = target_message_id {
            messages.retain(|m| m.id != mid);
        }
        let prompt = crate::rp::build_prompt(
            &character,
            &persona,
            &session,
            &messages,
            &session.settings,
        );
        RpPrepared {
            prompt,
            base_url,
            api_key,
            model,
            temperature: session.settings.temperature,
            max_tokens: session.settings.max_tokens.max(64),
            thinking,
            target_message_id,
            session_id: session.id,
            speaker: character.name.clone(),
        }
    };

    let _ = on_event.send(StreamEvent::RpStats {
        kept: prepared.prompt.kept,
        dropped: prepared.prompt.dropped,
        chars: prepared.prompt.used_chars,
    });

    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut streams = state
            .streams
            .lock()
            .map_err(|_| "流状态被占用".to_string())?;
        streams.insert(req.request_id.clone(), cancel.clone());
    }

    let outcome = llm::stream_chat_messages(
        &state.http,
        &prepared.base_url,
        &prepared.api_key,
        &prepared.model,
        &prepared.prompt.messages,
        Some(prepared.temperature),
        prepared.max_tokens,
        &prepared.thinking,
        cancel,
        &on_event,
    )
    .await;

    if let Ok(mut streams) = state.streams.lock() {
        streams.remove(&req.request_id);
    }

    if let llm::StreamOutcome::Done(text) = outcome {
        if text.trim().is_empty() {
            let _ = on_event.send(StreamEvent::Error {
                message: "模型没有返回内容，请重试".into(),
            });
        } else {
            let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
            match prepared.target_message_id {
                Some(mid) => {
                    db::append_rp_swipe(&conn, mid, &text)?;
                }
                None => {
                    db::add_rp_assistant_message(
                        &conn,
                        prepared.session_id,
                        &prepared.speaker,
                        &text,
                    )?;
                }
            }
        }
    }
    Ok(())
}

/// Generate a role-play character draft from a free-form description.
/// Streams progress events; resolves with the parsed draft so the editor can
/// be prefilled. Nothing is saved to the database here.
#[tauri::command]
pub async fn rp_generate_character(
    state: State<'_, AppState>,
    request_id: String,
    prompt: String,
    on_event: Channel<StreamEvent>,
) -> Result<RpCharacterInput, String> {
    if request_id.trim().is_empty() {
        return Err("缺少请求编号".into());
    }
    let prompt = prompt.trim().to_string();
    if prompt.is_empty() {
        return Err("请先描述你想要的角色".into());
    }
    if prompt.chars().count() > 4000 {
        return Err("角色描述最多 4000 字".into());
    }
    let (base_url, api_key, model, temperature, max_tokens, thinking) = {
        let conn = state.db.lock().map_err(|_| "数据库被占用".to_string())?;
        let app = db::load_app_settings(&conn)?;
        let base_url = db::raw_setting(&conn, "llm_base_url").unwrap_or_default();
        let api_key = db::raw_setting(&conn, "llm_api_key").unwrap_or_default();
        let model = db::raw_setting(&conn, "llm_model").unwrap_or_default();
        if base_url.trim().is_empty() || api_key.trim().is_empty() || model.trim().is_empty() {
            return Err(
                "还没有配置模型接口。请到「设置 → 模型配置」填写接口地址、API Key 和默认模型。"
                    .into(),
            );
        }
        (
            base_url,
            api_key,
            model,
            app.llm_temperature.clamp(0.7, 1.0),
            app.llm_max_tokens.clamp(2048, 4096),
            app.llm_thinking,
        )
    };
    let messages = crate::rp::build_generation_messages(&prompt);
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut streams = state
            .streams
            .lock()
            .map_err(|_| "流状态被占用".to_string())?;
        streams.insert(request_id.clone(), cancel.clone());
    }
    let outcome = llm::stream_chat_messages(
        &state.http,
        &base_url,
        &api_key,
        &model,
        &messages,
        Some(temperature),
        max_tokens,
        &thinking,
        cancel,
        &on_event,
    )
    .await;
    if let Ok(mut streams) = state.streams.lock() {
        streams.remove(&request_id);
    }
    match outcome {
        llm::StreamOutcome::Done(text) => crate::rp::parse_generated_character(&text),
        llm::StreamOutcome::Cancelled => Err("cancelled".into()),
        llm::StreamOutcome::Error(message) => Err(message),
    }
}
