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

/// One chat message sent to an OpenAI-compatible endpoint.
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RpSessionSettings {
    pub temperature: f64,
    pub max_tokens: u32,
    pub context_chars: u32,
}

impl Default for RpSessionSettings {
    fn default() -> Self {
        Self {
            temperature: 0.85,
            max_tokens: 2048,
            context_chars: 8000,
        }
    }
}

#[derive(Deserialize, Serialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RpCharacterInput {
    pub name: String,
    pub tagline: String,
    pub avatar: String,
    pub description: String,
    pub personality: String,
    pub scenario: String,
    pub first_mes: String,
    pub first_mes_third: String,
    pub alternate_greetings: Vec<String>,
    pub mes_example: String,
    pub system_prompt: String,
    pub post_history_instructions: String,
    pub tags: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RpCharacter {
    pub id: i64,
    pub name: String,
    pub tagline: String,
    pub avatar: String,
    pub description: String,
    pub personality: String,
    pub scenario: String,
    pub first_mes: String,
    pub first_mes_third: String,
    pub alternate_greetings: Vec<String>,
    pub mes_example: String,
    pub system_prompt: String,
    pub post_history_instructions: String,
    pub tags: Vec<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RpPersona {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub is_default: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RpSession {
    pub id: i64,
    pub character_id: i64,
    pub persona_id: Option<i64>,
    pub title: String,
    /// "first" | "third"
    pub mode: String,
    pub project_id: Option<i64>,
    pub settings: RpSessionSettings,
    pub message_count: i64,
    pub created_at: i64,
    pub updated_at: i64,
    pub last_message_at: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RpMessage {
    pub id: i64,
    pub session_id: i64,
    pub seq: i64,
    pub role: String,
    pub speaker: String,
    pub content: String,
    pub swipes: Vec<String>,
    pub active_swipe: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RpReplyRequest {
    pub request_id: String,
    pub session_id: i64,
    /// "send" | "regenerate"
    pub action: String,
    #[serde(default)]
    pub content: Option<String>,
    #[serde(default)]
    pub message_id: Option<i64>,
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
    /// Statistics for the role-play prompt that was actually sent.
    RpStats {
        kept: usize,
        dropped: usize,
        chars: usize,
    },
}
