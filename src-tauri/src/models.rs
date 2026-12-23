use serde::{Deserialize, Serialize};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: i64,
    pub title: String,
    pub author: String,
    pub status: String,
    pub style_preset: String,
    /// Target word count for a single AI generation (100–1500, step 50 in UI).
    pub gen_words: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub id: i64,
    pub title: String,
    pub author: String,
    pub status: String,
    pub chapter_count: i64,
    pub total_words: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChapterMeta {
    pub id: i64,
    pub idx: i64,
    pub title: String,
    pub summary: String,
    /// Planned beats / outline for this chapter (authored or AI-extracted).
    pub outline: String,
    pub status: String,
    pub word_count: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Chapter {
    pub id: i64,
    pub project_id: i64,
    pub idx: i64,
    pub title: String,
    pub summary: String,
    pub outline: String,
    pub status: String,
    pub content: String,
    pub word_count: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub project: Project,
    pub chapters: Vec<ChapterMeta>,
    pub total_words: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingType {
    pub key: String,
    pub label: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SettingItem {
    pub id: i64,
    pub type_key: String,
    pub name: String,
    pub ava: String,
    pub description: String,
    pub meta: Vec<String>,
}

/// Public view of app settings. The API key itself is never sent to JS;
/// only a masked hint and whether one is configured.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub llm_base_url: String,
    pub llm_model: String,
    pub llm_temperature: f64,
    pub llm_max_tokens: u32,
    /// "": follow the model's own default; "off": disable reasoning;
    /// "low" | "medium" | "high": ask reasoning models for that effort.
    pub llm_thinking: String,
    pub style_preset: String,
    pub auto_context: bool,
    pub auto_summary: bool,
    pub api_key_set: bool,
    pub api_key_masked: String,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DraftRequest {
    pub request_id: String,
    pub chapter_id: i64,
    pub action: String,
    #[serde(default)]
    pub para_index: Option<i64>,
    #[serde(default)]
    pub instruction: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ContextItem {
    pub tag: String,
    pub tag_class: String,
    pub text: String,
}

#[derive(Serialize, Clone)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum StreamEvent {
    Context { items: Vec<ContextItem> },
    Reasoning,
    Delta { text: String },
    Done { text: String },
    Error { message: String },
    Cancelled,
}
