use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection};
use serde_json::Value;

use crate::models::*;

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn word_count(s: &str) -> i64 {
    s.chars().filter(|c| !c.is_whitespace()).count() as i64
}

const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '长篇 · 连载中',
  style_preset TEXT NOT NULL DEFAULT '',
  system_prompt TEXT NOT NULL DEFAULT '',
  gen_words INTEGER NOT NULL DEFAULT 400,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chapters (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL,
  idx INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  outline TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo',
  content TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS setting_types (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS setting_items (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL DEFAULT 1,
  type_key TEXT NOT NULL,
  name TEXT NOT NULL,
  ava TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  meta TEXT NOT NULL DEFAULT '[]',
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rp_characters (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT '',
  scenario TEXT NOT NULL DEFAULT '',
  first_mes TEXT NOT NULL DEFAULT '',
  first_mes_third TEXT NOT NULL DEFAULT '',
  alternate_greetings TEXT NOT NULL DEFAULT '[]',
  mes_example TEXT NOT NULL DEFAULT '',
  system_prompt TEXT NOT NULL DEFAULT '',
  post_history_instructions TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rp_personas (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rp_sessions (
  id INTEGER PRIMARY KEY,
  character_id INTEGER NOT NULL,
  persona_id INTEGER,
  title TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'first',
  project_id INTEGER,
  settings TEXT NOT NULL DEFAULT '{}',
  memory_summary TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_message_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rp_messages (
  id INTEGER PRIMARY KEY,
  session_id INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  role TEXT NOT NULL,
  speaker TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  swipes TEXT NOT NULL DEFAULT '[]',
  active_swipe INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rp_sessions_character ON rp_sessions(character_id);
CREATE INDEX IF NOT EXISTS idx_rp_messages_session ON rp_messages(session_id, seq);
"#;

const DEFAULT_SETTINGS: &[(&str, &str)] = &[
    ("llm_base_url", ""),
    ("llm_api_key", ""),
    ("llm_model", ""),
    ("llm_temperature", "0.8"),
    ("llm_max_tokens", "8192"),
    ("llm_thinking", ""),
    ("style_preset", "冷硬 · 短句"),
    ("auto_context", "1"),
    ("auto_summary", "1"),
];

pub fn open_and_init(path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
        .map_err(|e| e.to_string())?;
    conn.execute_batch(SCHEMA).map_err(|e| e.to_string())?;
    seed_if_empty(&conn)?;
    for (k, v) in DEFAULT_SETTINGS {
        conn.execute(
            "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?1, ?2)",
            params![k, v],
        )
        .map_err(|e| e.to_string())?;
    }
    migrate_style_preset(&conn)?;
    migrate_system_prompt(&conn)?;
    migrate_gen_words(&conn)?;
    migrate_chapter_outline(&conn)?;
    ensure_default_persona(&conn)?;
    apply_dev_seed(&conn)?;
    // Reasoning models can spend the whole budget on thinking; bump the old
    // 2048 default so they still have room to output prose.
    if raw_setting(&conn, "llm_max_tokens").as_deref() == Some("2048") {
        set_app_setting(&conn, "llm_max_tokens", "8192")?;
    }
    Ok(conn)
}

fn seed_if_empty(conn: &Connection) -> Result<(), String> {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM projects", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if count > 0 {
        return Ok(());
    }
    let now = now_ms();
    conn.execute(
        "INSERT INTO projects (id, title, author, status, created_at, updated_at)
         VALUES (1, ?1, ?2, ?3, ?4, ?4)",
        params!["雪满弓刀", "", "长篇 · 连载中", now],
    )
    .map_err(|e| e.to_string())?;

    let chapters: [(&str, &str, &str, &str); 5] = [
        (
            "雪夜渡口",
            "done",
            "渡口的风停了。\n\n谢无咎把斗笠往下压了压，看河面上最后一条渡船靠岸。船头的老艄公直起腰喊了一声，声音被雪吞掉一半：「客官，再往前就没有渡口了。」\n\n「我知道。」他说。\n\n雪落在旧蓑衣上，落一层，化一层。三年前他也是从这条路上离开的，那时雪还没有这么大，河上也没有这么多灯。\n\n渡船解了缆绳，艄公没有再多看他一眼。谢无咎在渡口石阶上站了一会儿，从怀里摸出半块冷饼，掰碎了，喂给石阶下那只瘦得见骨的橘猫。\n\n猫吃完，抬头看了他一眼，蹿进雪里去了。他望着猫消失的方向，忽然想起很多年前，也有人这样喂过他。",
            "谢无咎归乡，在渡口喂猫，对岸亮起一盏灯",
        ),
        (
            "灯下故人",
            "draft",
            "雪下了一夜。\n\n谢无咎推开酒肆的门，风雪灌进来，他眯了眯眼。\n\n柜台后头的人没有抬头，只说了一句：「坐吧，酒温着。」\n\n他愣了一下。这句话，三年前有人说过。",
            "酒肆避雪，旧识认出残铁剑",
        ),
        ("旧债", "todo", "", "灯的主人现身，债主浮出水面"),
        ("雪盲", "todo", "", ""),
        ("河灯", "todo", "", ""),
    ];

    for (i, (title, status, content, summary)) in chapters.iter().enumerate() {
        conn.execute(
            "INSERT INTO chapters (project_id, idx, title, summary, status, content, updated_at)
             VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6)",
            params![(i + 1) as i64, title, summary, status, content, now],
        )
        .map_err(|e| e.to_string())?;
    }

    let types: [(&str, &str, i64); 5] = [
        ("char", "角色", 1),
        ("style", "文风", 2),
        ("place", "地点", 3),
        ("item", "物品", 4),
        ("faction", "势力", 5),
    ];
    for (key, label, sort) in types {
        conn.execute(
            "INSERT INTO setting_types (key, label, sort) VALUES (?1, ?2, ?3)",
            params![key, label, sort],
        )
        .map_err(|e| e.to_string())?;
    }

    let items: [(&str, &str, &str, &str, &str, &str); 6] = [
        ("char", "谢无咎", "谢", "落魄剑客，三年前离乡。寡言，左手虎口有旧伤，惯用一把无鞘的残铁剑。", r#"["本章出场","最近：第 1 章","别名：阿咎"]"#, "1"),
        ("char", "阿蘅", "蘅", "渡口酒肆掌柜，知晓谢无咎的旧事。说话慢，总在擦同一只杯子。", r#"["最近：第 2 章","别名：无"]"#, "2"),
        ("place", "渡口", "渡", "故事起点。冬季封渡，只余一条乌篷船。石阶下常有一只橘猫。", r#"["本章出场","别名：南津渡"]"#, "3"),
        ("item", "残铁剑", "剑", "无鞘，剑身七缺。剑柄缠布已发黑，是谢无咎亡师所遗。", r#"["状态：随身"]"#, "4"),
        ("faction", "债主", "债", "身份未明。与谢无咎有一笔旧债，对岸那盏灯疑似其所留。", r#"["最近：第 3 章（计划中）"]"#, "5"),
        ("item", "灯", "灯", "对岸石阶尽头的一盏油灯，雪夜不灭。无人认领，亦无人吹灭。", r#"["伏笔：未回收"]"#, "6"),
    ];
    for (type_key, name, ava, desc, meta, sort) in items {
        conn.execute(
            "INSERT INTO setting_items (project_id, type_key, name, ava, description, meta, sort, updated_at)
             VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![type_key, name, ava, desc, meta, sort.parse::<i64>().unwrap_or(0), now],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

const DEFAULT_STYLES: &[(&str, &str)] = &[
    ("冷硬 · 短句", "句子短促，动词有力，少用形容词和修饰语，画面冷峻克制。"),
    ("细腻 · 长句", "多用长句与细节描写，注重环境、感官与心理的层层铺陈，节奏舒缓。"),
    ("古雅 · 半文白", "用词典雅，略带文言节奏，避免现代口语与网络词汇。"),
    ("轻快 · 短段", "段落短小，节奏明快，对话灵动，少沉闷铺陈。"),
    ("平实 · 叙述", "语言平实克制，以叙述推进情节，不堆砌辞藻。"),
];

fn insert_default_styles(conn: &Connection, project_id: i64, now: i64) -> Result<(), String> {
    for (i, (name, desc)) in DEFAULT_STYLES.iter().enumerate() {
        conn.execute(
            "INSERT INTO setting_items (project_id, type_key, name, ava, description, meta, sort, updated_at)
             VALUES (?1, 'style', ?2, ?3, ?4, '[]', ?5, ?6)",
            params![project_id, name, first_char(name), desc, 100 + i as i64, now],
        )
        .map_err(|e| format!("初始化文风失败：{e}"))?;
    }
    Ok(())
}

/// One-time / idempotent migration: add `projects.system_prompt` on old databases.
fn migrate_system_prompt(conn: &Connection) -> Result<(), String> {
    let mut has_col = false;
    {
        let mut stmt = conn
            .prepare("PRAGMA table_info(projects)")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?;
        for n in rows {
            if n.map_err(|e| e.to_string())? == "system_prompt" {
                has_col = true;
            }
        }
    }
    if !has_col {
        conn.execute(
            "ALTER TABLE projects ADD COLUMN system_prompt TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// One-time / idempotent migration: add `projects.gen_words` on old databases.
fn migrate_gen_words(conn: &Connection) -> Result<(), String> {
    let mut has_col = false;
    {
        let mut stmt = conn
            .prepare("PRAGMA table_info(projects)")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?;
        for n in rows {
            if n.map_err(|e| e.to_string())? == "gen_words" {
                has_col = true;
            }
        }
    }
    if !has_col {
        conn.execute(
            "ALTER TABLE projects ADD COLUMN gen_words INTEGER NOT NULL DEFAULT 400",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub const GEN_WORDS_MIN: i64 = 100;
pub const GEN_WORDS_MAX: i64 = 1500;
pub const GEN_WORDS_DEFAULT: i64 = 400;

pub fn get_gen_words(conn: &Connection, project_id: i64) -> Result<i64, String> {
    let words: i64 = conn
        .query_row(
            "SELECT gen_words FROM projects WHERE id = ?1",
            params![project_id],
            |r| r.get(0),
        )
        .map_err(|_| "作品不存在".to_string())?;
    Ok(words.clamp(GEN_WORDS_MIN, GEN_WORDS_MAX))
}

pub fn set_gen_words(conn: &Connection, project_id: i64, words: i64) -> Result<i64, String> {
    if !(GEN_WORDS_MIN..=GEN_WORDS_MAX).contains(&words) {
        return Err(format!(
            "每次生成字数需在 {}～{} 之间",
            GEN_WORDS_MIN, GEN_WORDS_MAX
        ));
    }
    let changed = conn
        .execute(
            "UPDATE projects SET gen_words = ?1, updated_at = ?2 WHERE id = ?3",
            params![words, now_ms(), project_id],
        )
        .map_err(|e| format!("保存字数设置失败：{e}"))?;
    if changed == 0 {
        return Err("作品不存在".into());
    }
    Ok(words)
}

/// One-time / idempotent migration: add `chapters.outline` on old databases.
fn migrate_chapter_outline(conn: &Connection) -> Result<(), String> {
    let mut has_col = false;
    {
        let mut stmt = conn
            .prepare("PRAGMA table_info(chapters)")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?;
        for n in rows {
            if n.map_err(|e| e.to_string())? == "outline" {
                has_col = true;
            }
        }
    }
    if !has_col {
        conn.execute(
            "ALTER TABLE chapters ADD COLUMN outline TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn get_system_prompt(conn: &Connection, project_id: i64) -> Result<String, String> {
    conn.query_row(
        "SELECT system_prompt FROM projects WHERE id = ?1",
        params![project_id],
        |r| r.get::<_, String>(0),
    )
    .map_err(|_| "作品不存在".to_string())
}

pub fn set_system_prompt(conn: &Connection, project_id: i64, content: &str) -> Result<(), String> {
    let content = content.trim();
    if content.chars().count() > 4000 {
        return Err("提示词最多 4000 字".into());
    }
    let changed = conn
        .execute(
            "UPDATE projects SET system_prompt = ?1, updated_at = ?2 WHERE id = ?3",
            params![content, now_ms(), project_id],
        )
        .map_err(|e| format!("保存提示词失败：{e}"))?;
    if changed == 0 {
        return Err("作品不存在".into());
    }
    Ok(())
}

/// One-time / idempotent migration:
/// - add `projects.style_preset` (per-novel active style) on old databases;
/// - make sure the built-in `style` (文风) tab exists and built-in tabs keep their order;
/// - seed default style cards per novel and give each novel an active style.
fn migrate_style_preset(conn: &Connection) -> Result<(), String> {
    let mut has_col = false;
    {
        let mut stmt = conn.prepare("PRAGMA table_info(projects)").map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?;
        for n in rows {
            if n.map_err(|e| e.to_string())? == "style_preset" {
                has_col = true;
            }
        }
    }
    if !has_col {
        conn.execute(
            "ALTER TABLE projects ADD COLUMN style_preset TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| e.to_string())?;
    }

    conn.execute(
        "INSERT OR IGNORE INTO setting_types (key, label, sort) VALUES ('style', '文风', 2)",
        [],
    )
    .map_err(|e| e.to_string())?;
    for (key, label, sort) in [
        ("char", "角色", 1i64),
        ("style", "文风", 2),
        ("place", "地点", 3),
        ("item", "物品", 4),
        ("faction", "势力", 5),
    ] {
        conn.execute(
            "UPDATE setting_types SET label = ?1, sort = ?2 WHERE key = ?3",
            params![label, sort, key],
        )
        .map_err(|e| e.to_string())?;
    }

    let fallback = raw_setting(conn, "style_preset")
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "冷硬 · 短句".to_string());
    let now = now_ms();
    let projects: Vec<(i64, String)> = {
        let mut stmt = conn
            .prepare("SELECT id, style_preset FROM projects")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        let mut v = Vec::new();
        for r in rows {
            v.push(r.map_err(|e| e.to_string())?);
        }
        v
    };
    for (pid, current) in projects {
        let style_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM setting_items WHERE project_id = ?1 AND type_key = 'style'",
                params![pid],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if style_count == 0 {
            insert_default_styles(conn, pid, now)?;
        }
        if current.trim().is_empty() {
            conn.execute(
                "UPDATE projects SET style_preset = ?1 WHERE id = ?2",
                params![fallback, pid],
            )
            .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Load a local-only dev config for the test model so the app works out of
/// the box in development, without committing any credential. The config is
/// embedded by build.rs from `dev.local.json` for debug builds only.
fn apply_dev_seed(conn: &Connection) -> Result<(), String> {
    let key: String = conn
        .query_row("SELECT value FROM app_settings WHERE key = 'llm_api_key'", [], |r| r.get(0))
        .unwrap_or_default();
    let base: String = conn
        .query_row("SELECT value FROM app_settings WHERE key = 'llm_base_url'", [], |r| r.get(0))
        .unwrap_or_default();
    if !key.trim().is_empty() || !base.trim().is_empty() {
        return Ok(());
    }
    let raw = match option_env!("MOXU_DEV_CONFIG") {
        Some(s) if !s.trim().is_empty() => s.to_string(),
        _ => return Ok(()),
    };
    let Ok(v) = serde_json::from_str::<Value>(&raw) else {
        return Ok(());
    };
    let pairs = [
        ("llm_base_url", v.get("baseUrl").and_then(|x| x.as_str()).unwrap_or("")),
        ("llm_api_key", v.get("apiKey").and_then(|x| x.as_str()).unwrap_or("")),
        ("llm_model", v.get("model").and_then(|x| x.as_str()).unwrap_or("")),
    ];
    for (k, val) in pairs {
        if val.is_empty() {
            continue;
        }
        conn.execute(
            "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![k, val],
        )
        .map_err(|e| e.to_string())?;
    }
    if let Some(t) = v.get("temperature").and_then(|x| x.as_f64()) {
        conn.execute("UPDATE app_settings SET value = ?1 WHERE key = 'llm_temperature'", params![t.to_string()])
            .map_err(|e| e.to_string())?;
    }
    if let Some(m) = v.get("maxTokens").and_then(|x| x.as_u64()) {
        conn.execute("UPDATE app_settings SET value = ?1 WHERE key = 'llm_max_tokens'", params![m.to_string()])
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/* ---------- projects / chapters ---------- */

pub fn get_overview(conn: &Connection, project_id: i64) -> Result<Overview, String> {
    let project = conn
        .query_row(
            "SELECT id, title, author, status, style_preset, gen_words FROM projects WHERE id = ?1",
            params![project_id],
            |r| {
                Ok(Project {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    author: r.get(2)?,
                    status: r.get(3)?,
                    style_preset: r.get(4)?,
                    gen_words: r.get(5)?,
                })
            },
        )
        .map_err(|_| "作品不存在".to_string())?;

    let mut stmt = conn
        .prepare("SELECT id, idx, title, summary, outline, status, content FROM chapters WHERE project_id = ?1 ORDER BY idx ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![project.id], |r| {
            let content: String = r.get(6)?;
            Ok(ChapterMeta {
                id: r.get(0)?,
                idx: r.get(1)?,
                title: r.get(2)?,
                summary: r.get(3)?,
                outline: r.get(4)?,
                status: r.get(5)?,
                word_count: word_count(&content),
            })
        })
        .map_err(|e| e.to_string())?;
    let mut chapters = Vec::new();
    for c in rows {
        chapters.push(c.map_err(|e| e.to_string())?);
    }
    let total_words = chapters.iter().map(|c| c.word_count).sum();
    Ok(Overview {
        project,
        chapters,
        total_words,
    })
}

pub fn get_chapter(conn: &Connection, id: i64) -> Result<Chapter, String> {
    conn.query_row(
        "SELECT id, project_id, idx, title, summary, outline, status, content FROM chapters WHERE id = ?1",
        params![id],
        |r| {
            let content: String = r.get(7)?;
            Ok(Chapter {
                id: r.get(0)?,
                project_id: r.get(1)?,
                idx: r.get(2)?,
                title: r.get(3)?,
                summary: r.get(4)?,
                outline: r.get(5)?,
                status: r.get(6)?,
                word_count: word_count(&content),
                content,
            })
        },
    )
    .map_err(|e| format!("读取章节失败：{e}"))
}

/* ---------- projects ---------- */

pub fn list_projects(conn: &Connection) -> Result<Vec<ProjectSummary>, String> {
    use std::collections::HashMap;

    let mut stmt = conn
        .prepare("SELECT id, title, author, status, updated_at FROM projects ORDER BY updated_at DESC, id DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(ProjectSummary {
                id: r.get(0)?,
                title: r.get(1)?,
                author: r.get(2)?,
                status: r.get(3)?,
                updated_at: r.get(4)?,
                chapter_count: 0,
                total_words: 0,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut list = Vec::new();
    for p in rows {
        list.push(p.map_err(|e| e.to_string())?);
    }

    let mut totals: HashMap<i64, (i64, i64)> = HashMap::new();
    let mut cstmt = conn
        .prepare("SELECT project_id, content FROM chapters")
        .map_err(|e| e.to_string())?;
    let crows = cstmt
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
        .map_err(|e| e.to_string())?;
    for row in crows {
        let (pid, content) = row.map_err(|e| e.to_string())?;
        let entry = totals.entry(pid).or_insert((0, 0));
        entry.0 += 1;
        entry.1 += word_count(&content);
    }
    for p in &mut list {
        if let Some((count, words)) = totals.get(&p.id) {
            p.chapter_count = *count;
            p.total_words = *words;
        }
    }
    Ok(list)
}

pub fn create_project(conn: &Connection, title: &str, author: &str) -> Result<Project, String> {
    let title = title.trim();
    let author = author.trim();
    if title.is_empty() {
        return Err("书名不能为空".into());
    }
    if title.chars().count() > 30 {
        return Err("书名最多 30 个字".into());
    }
    let style_default = "冷硬 · 短句";
    let now = now_ms();
    conn.execute(
        "INSERT INTO projects (title, author, status, style_preset, created_at, updated_at) VALUES (?1, ?2, '连载中', ?3, ?4, ?4)",
        params![title, author, style_default, now],
    )
    .map_err(|e| format!("创建小说失败：{e}"))?;
    let id = conn.last_insert_rowid();
    conn.execute(
        "INSERT INTO chapters (project_id, idx, title, summary, status, content, updated_at) VALUES (?1, 1, '开篇', '', 'todo', '', ?2)",
        params![id, now],
    )
    .map_err(|e| format!("创建章节失败：{e}"))?;
    insert_default_styles(conn, id, now)?;
    Ok(Project {
        id,
        title: title.to_string(),
        author: author.to_string(),
        status: "连载中".into(),
        style_preset: style_default.into(),
        gen_words: GEN_WORDS_DEFAULT,
    })
}

pub fn update_project(conn: &Connection, id: i64, title: &str, author: &str) -> Result<Project, String> {
    let title = title.trim();
    let author = author.trim();
    if title.is_empty() {
        return Err("书名不能为空".into());
    }
    if title.chars().count() > 30 {
        return Err("书名最多 30 个字".into());
    }
    let changed = conn
        .execute(
            "UPDATE projects SET title = ?1, author = ?2, updated_at = ?3 WHERE id = ?4",
            params![title, author, now_ms(), id],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("作品不存在".into());
    }
    let (status, style_preset, gen_words): (String, String, i64) = conn
        .query_row(
            "SELECT status, style_preset, gen_words FROM projects WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .unwrap_or_default();
    Ok(Project {
        id,
        title: title.to_string(),
        author: author.to_string(),
        status,
        style_preset,
        gen_words,
    })
}

pub fn set_project_style(conn: &Connection, project_id: i64, style_preset: &str) -> Result<Project, String> {
    let style_preset = style_preset.trim();
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM setting_items WHERE project_id = ?1 AND type_key = 'style' AND name = ?2",
            params![project_id, style_preset],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("文风不存在".into());
    }
    conn.execute(
        "UPDATE projects SET style_preset = ?1 WHERE id = ?2",
        params![style_preset, project_id],
    )
    .map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT id, title, author, status, style_preset, gen_words FROM projects WHERE id = ?1",
        params![project_id],
        |r| {
            Ok(Project {
                id: r.get(0)?,
                title: r.get(1)?,
                author: r.get(2)?,
                status: r.get(3)?,
                style_preset: r.get(4)?,
                gen_words: r.get(5)?,
            })
        },
    )
    .map_err(|_| "作品不存在".to_string())
}

pub fn delete_project(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM setting_items WHERE project_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM chapters WHERE project_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM projects WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn save_chapter_content(conn: &Connection, id: i64, content: &str) -> Result<i64, String> {
    let now = now_ms();
    conn.execute(
        "UPDATE chapters SET content = ?1, updated_at = ?2 WHERE id = ?3",
        params![content, now, id],
    )
    .map_err(|e| format!("保存失败：{e}"))?;
    conn.execute(
        "UPDATE projects SET updated_at = ?1 WHERE id = (SELECT project_id FROM chapters WHERE id = ?2)",
        params![now, id],
    )
    .ok();
    Ok(word_count(content))
}

/// Delete a chapter and renumber the remaining chapters of the same novel
/// sequentially so 「第 N 章」 stays contiguous.
pub fn delete_chapter(conn: &Connection, id: i64) -> Result<(), String> {
    let project_id: i64 = conn
        .query_row(
            "SELECT project_id FROM chapters WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .map_err(|_| "章节不存在".to_string())?;
    conn.execute("DELETE FROM chapters WHERE id = ?1", params![id])
        .map_err(|e| format!("删除章节失败：{e}"))?;
    let ids: Vec<i64> = {
        let mut stmt = conn
            .prepare("SELECT id FROM chapters WHERE project_id = ?1 ORDER BY idx ASC, id ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![project_id], |r| r.get::<_, i64>(0))
            .map_err(|e| e.to_string())?;
        let mut v = Vec::new();
        for r in rows {
            v.push(r.map_err(|e| e.to_string())?);
        }
        v
    };
    for (i, cid) in ids.iter().enumerate() {
        conn.execute(
            "UPDATE chapters SET idx = ?1 WHERE id = ?2",
            params![(i + 1) as i64, cid],
        )
        .map_err(|e| e.to_string())?;
    }
    conn.execute(
        "UPDATE projects SET updated_at = ?1 WHERE id = ?2",
        params![now_ms(), project_id],
    )
    .ok();
    Ok(())
}

pub fn update_chapter_meta(
    conn: &Connection,
    id: i64,
    title: &str,
    outline: &str,
    status: &str,
) -> Result<(), String> {
    let title = title.trim();
    if title.is_empty() {
        return Err("章节标题不能为空".into());
    }
    if title.chars().count() > 60 {
        return Err("章节标题最多 60 个字".into());
    }
    let outline = outline.trim();
    if outline.chars().count() > 4000 {
        return Err("章节梗概最多 4000 字".into());
    }
    if !matches!(status, "todo" | "draft" | "done") {
        return Err("章节状态无效".into());
    }
    let now = now_ms();
    let changed = conn
        .execute(
            "UPDATE chapters SET title = ?1, outline = ?2, status = ?3, updated_at = ?4 WHERE id = ?5",
            params![title, outline, status, now, id],
        )
        .map_err(|e| format!("保存章节信息失败：{e}"))?;
    if changed == 0 {
        return Err("章节不存在".into());
    }
    conn.execute(
        "UPDATE projects SET updated_at = ?1 WHERE id = (SELECT project_id FROM chapters WHERE id = ?2)",
        params![now, id],
    )
    .ok();
    Ok(())
}

pub fn create_chapter(conn: &Connection, project_id: i64, title: &str) -> Result<Chapter, String> {
    let title = title.trim();
    if title.is_empty() {
        return Err("章节标题不能为空".into());
    }
    let next_idx: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(idx), 0) + 1 FROM chapters WHERE project_id = ?1",
            params![project_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    let now = now_ms();
    conn.execute(
        "INSERT INTO chapters (project_id, idx, title, summary, status, content, updated_at)
         VALUES (?1, ?2, ?3, '', 'todo', '', ?4)",
        params![project_id, next_idx, title, now],
    )
    .map_err(|e| format!("新建章节失败：{e}"))?;
    let id = conn.last_insert_rowid();
    get_chapter(conn, id)
}

/* ---------- setting types ---------- */

pub fn list_setting_types(conn: &Connection) -> Result<Vec<SettingType>, String> {
    let mut stmt = conn
        .prepare("SELECT key, label FROM setting_types ORDER BY sort ASC, rowid ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(SettingType {
                key: r.get(0)?,
                label: r.get(1)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for t in rows {
        out.push(t.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn add_setting_type(conn: &Connection, label: &str) -> Result<SettingType, String> {
    let label = label.trim();
    if label.is_empty() {
        return Err("分类名称不能为空".into());
    }
    if label.chars().count() > 8 {
        return Err("分类名称最多 8 个字".into());
    }
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM setting_types WHERE label = ?1",
            params![label],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if exists > 0 {
        return Err("该分类已存在".into());
    }
    let sort: i64 = conn
        .query_row("SELECT COALESCE(MAX(sort), 0) + 1 FROM setting_types", [], |r| r.get(0))
        .unwrap_or(1);
    let key = format!("t_{}", now_ms());
    conn.execute(
        "INSERT INTO setting_types (key, label, sort) VALUES (?1, ?2, ?3)",
        params![key, label, sort],
    )
    .map_err(|e| e.to_string())?;
    Ok(SettingType { key, label: label.to_string() })
}

pub fn delete_setting_type(conn: &Connection, key: &str) -> Result<(), String> {
    if key == "char" || key == "style" {
        return Err("内置分类不可删除".into());
    }
    conn.execute("DELETE FROM setting_items WHERE type_key = ?1", params![key])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM setting_types WHERE key = ?1", params![key])
        .map_err(|e| e.to_string())?;
    Ok(())
}

/* ---------- setting items ---------- */

fn parse_meta(raw: &str) -> Vec<String> {
    serde_json::from_str::<Vec<String>>(raw).unwrap_or_default()
}

pub fn list_setting_items(conn: &Connection, project_id: i64) -> Result<Vec<SettingItem>, String> {
    let mut stmt = conn
        .prepare("SELECT id, type_key, name, ava, description, meta FROM setting_items WHERE project_id = ?1 ORDER BY sort ASC, id ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![project_id], |r| {
            let meta_raw: String = r.get(5)?;
            Ok(SettingItem {
                id: r.get(0)?,
                type_key: r.get(1)?,
                name: r.get(2)?,
                ava: r.get(3)?,
                description: r.get(4)?,
                meta: parse_meta(&meta_raw),
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for it in rows {
        out.push(it.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

fn first_char(s: &str) -> String {
    s.trim().chars().take(1).collect()
}

pub fn add_setting_item(
    conn: &Connection,
    project_id: i64,
    type_key: &str,
    name: &str,
    description: &str,
) -> Result<SettingItem, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("名称不能为空".into());
    }
    let type_ok: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM setting_types WHERE key = ?1",
            params![type_key],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if type_ok == 0 {
        return Err("分类不存在".into());
    }
    let dup: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM setting_items WHERE name = ?1 AND project_id = ?2",
            params![name, project_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if dup > 0 {
        return Err("同名设定已存在".into());
    }
    let sort: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort), 0) + 1 FROM setting_items WHERE project_id = ?1",
            params![project_id],
            |r| r.get(0),
        )
        .unwrap_or(1);
    let desc = if description.trim().is_empty() {
        "（暂无描述）".to_string()
    } else {
        description.trim().to_string()
    };
    conn.execute(
        "INSERT INTO setting_items (project_id, type_key, name, ava, description, meta, sort, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, '[]', ?6, ?7)",
        params![project_id, type_key, name, first_char(name), desc, sort, now_ms()],
    )
    .map_err(|e| format!("保存失败：{e}"))?;
    let id = conn.last_insert_rowid();
    if type_key == "style" {
        let active: String = conn
            .query_row("SELECT style_preset FROM projects WHERE id = ?1", params![project_id], |r| r.get(0))
            .unwrap_or_default();
        if active.trim().is_empty() {
            conn.execute(
                "UPDATE projects SET style_preset = ?1 WHERE id = ?2",
                params![name, project_id],
            )
            .ok();
        }
    }
    Ok(SettingItem {
        id,
        type_key: type_key.to_string(),
        name: name.to_string(),
        ava: first_char(name),
        description: desc,
        meta: vec![],
    })
}

pub fn update_setting_item(
    conn: &Connection,
    id: i64,
    type_key: &str,
    name: &str,
    description: &str,
) -> Result<SettingItem, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("名称不能为空".into());
    }
    let (project_id, old_type, old_name): (i64, String, String) = conn
        .query_row(
            "SELECT project_id, type_key, name FROM setting_items WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| "设定不存在".to_string())?;
    let dup: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM setting_items WHERE name = ?1 AND project_id = ?2 AND id <> ?3",
            params![name, project_id, id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if dup > 0 {
        return Err("同名设定已存在".into());
    }
    let desc = if description.trim().is_empty() {
        "（暂无描述）".to_string()
    } else {
        description.trim().to_string()
    };
    let changed = conn
        .execute(
            "UPDATE setting_items SET type_key = ?1, name = ?2, ava = ?3, description = ?4, updated_at = ?5 WHERE id = ?6",
            params![type_key, name, first_char(name), desc, now_ms(), id],
        )
        .map_err(|e| format!("保存失败：{e}"))?;
    if changed == 0 {
        return Err("设定不存在".into());
    }
    // Keep the novel's active style pointing at the right item when style cards are renamed / moved.
    let active: String = conn
        .query_row("SELECT style_preset FROM projects WHERE id = ?1", params![project_id], |r| r.get(0))
        .unwrap_or_default();
    if old_type == "style" && active == old_name {
        if type_key == "style" {
            conn.execute(
                "UPDATE projects SET style_preset = ?1 WHERE id = ?2",
                params![name, project_id],
            )
            .ok();
        } else {
            let next: String = conn
                .query_row(
                    "SELECT name FROM setting_items WHERE project_id = ?1 AND type_key = 'style' ORDER BY sort ASC, id ASC LIMIT 1",
                    params![project_id],
                    |r| r.get(0),
                )
                .unwrap_or_default();
            conn.execute(
                "UPDATE projects SET style_preset = ?1 WHERE id = ?2",
                params![next, project_id],
            )
            .ok();
        }
    } else if type_key == "style" && active.trim().is_empty() {
        conn.execute(
            "UPDATE projects SET style_preset = ?1 WHERE id = ?2",
            params![name, project_id],
        )
        .ok();
    }
    let meta_raw: String = conn
        .query_row("SELECT meta FROM setting_items WHERE id = ?1", params![id], |r| r.get(0))
        .unwrap_or_else(|_| "[]".into());
    Ok(SettingItem {
        id,
        type_key: type_key.to_string(),
        name: name.to_string(),
        ava: first_char(name),
        description: desc,
        meta: parse_meta(&meta_raw),
    })
}

pub fn delete_setting_item(conn: &Connection, id: i64) -> Result<(), String> {
    let info: Option<(i64, String, String)> = conn
        .query_row(
            "SELECT project_id, type_key, name FROM setting_items WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok();
    conn.execute("DELETE FROM setting_items WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if let Some((project_id, type_key, name)) = info {
        if type_key == "style" {
            let active: String = conn
                .query_row("SELECT style_preset FROM projects WHERE id = ?1", params![project_id], |r| r.get(0))
                .unwrap_or_default();
            if active == name {
                let next: String = conn
                    .query_row(
                        "SELECT name FROM setting_items WHERE project_id = ?1 AND type_key = 'style' ORDER BY sort ASC, id ASC LIMIT 1",
                        params![project_id],
                        |r| r.get(0),
                    )
                    .unwrap_or_default();
                conn.execute(
                    "UPDATE projects SET style_preset = ?1 WHERE id = ?2",
                    params![next, project_id],
                )
                .ok();
            }
        }
    }
    Ok(())
}

/* ---------- app settings ---------- */

pub fn raw_setting(conn: &Connection, key: &str) -> Option<String> {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |r| r.get::<_, String>(0),
    )
    .ok()
}

pub fn set_app_setting(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn mask_key(key: &str) -> String {
    let key = key.trim();
    if key.is_empty() {
        return String::new();
    }
    let tail: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
    format!("sk-••••••{tail}")
}

pub fn load_app_settings(conn: &Connection) -> Result<AppSettings, String> {
    let get = |k: &str| raw_setting(conn, k).unwrap_or_default();
    let api_key = get("llm_api_key");
    let temperature = get("llm_temperature").parse::<f64>().unwrap_or(0.8);
    let max_tokens = get("llm_max_tokens").parse::<u32>().unwrap_or(2048);
    Ok(AppSettings {
        llm_base_url: get("llm_base_url"),
        llm_model: get("llm_model"),
        llm_temperature: temperature,
        llm_max_tokens: max_tokens,
        llm_thinking: get("llm_thinking"),
        style_preset: get("style_preset"),
        auto_context: get("auto_context") == "1",
        auto_summary: get("auto_summary") == "1",
        api_key_set: !api_key.trim().is_empty(),
        api_key_masked: mask_key(&api_key),
    })
}

pub fn export_book(conn: &Connection, project_id: i64, format: &str) -> Result<(String, String), String> {
    let project: Project = conn
        .query_row(
            "SELECT id, title, author, status, style_preset, gen_words FROM projects WHERE id = ?1",
            params![project_id],
            |r| {
                Ok(Project {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    author: r.get(2)?,
                    status: r.get(3)?,
                    style_preset: r.get(4)?,
                    gen_words: r.get(5)?,
                })
            },
        )
        .map_err(|e| format!("读取作品失败：{e}"))?;
    let mut stmt = conn
        .prepare("SELECT idx, title, content FROM chapters WHERE project_id = ?1 ORDER BY idx ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![project_id], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?))
        })
        .map_err(|e| e.to_string())?;

    let is_md = format != "txt";
    let mut out = String::new();
    if is_md {
        out.push_str(&format!("# {}\n\n", project.title));
    } else {
        out.push_str(&format!("{}\n\n", project.title));
    }
    for row in rows {
        let (idx, title, content) = row.map_err(|e| e.to_string())?;
        if is_md {
            out.push_str(&format!("## 第 {idx} 章 {title}\n\n"));
        } else {
            out.push_str(&format!("第 {idx} 章 {title}\n\n"));
        }
        if content.trim().is_empty() {
            out.push_str("（本章暂无正文）\n\n");
        } else {
            out.push_str(content.trim());
            out.push_str("\n\n");
        }
    }
    Ok((out, project.title))
}

/* ---------------- role-play ---------------- */

const RP_CHAR_COLS: &str = "id, name, tagline, avatar, description, personality, scenario, first_mes, first_mes_third, alternate_greetings, mes_example, system_prompt, post_history_instructions, tags, created_at, updated_at";
const RP_MESSAGE_COLS: &str = "id, session_id, seq, role, speaker, content, swipes, active_swipe, created_at, updated_at";
const RP_SESSION_SELECT: &str = "SELECT s.id, s.character_id, s.persona_id, s.title, s.mode, s.project_id, s.settings, (SELECT COUNT(*) FROM rp_messages m WHERE m.session_id = s.id), s.created_at, s.updated_at, s.last_message_at FROM rp_sessions s";

fn parse_json_list(raw: &str) -> Vec<String> {
    serde_json::from_str::<Vec<String>>(raw).unwrap_or_default()
}

fn json_list(items: &[String]) -> String {
    serde_json::to_string(items).unwrap_or_else(|_| "[]".into())
}

fn rp_char_from_row(r: &rusqlite::Row) -> rusqlite::Result<RpCharacter> {
    let alt: String = r.get(9)?;
    let tags: String = r.get(13)?;
    Ok(RpCharacter {
        id: r.get(0)?,
        name: r.get(1)?,
        tagline: r.get(2)?,
        avatar: r.get(3)?,
        description: r.get(4)?,
        personality: r.get(5)?,
        scenario: r.get(6)?,
        first_mes: r.get(7)?,
        first_mes_third: r.get(8)?,
        alternate_greetings: parse_json_list(&alt),
        mes_example: r.get(10)?,
        system_prompt: r.get(11)?,
        post_history_instructions: r.get(12)?,
        tags: parse_json_list(&tags),
        created_at: r.get(14)?,
        updated_at: r.get(15)?,
    })
}

fn clean_rp_character_input(input: &RpCharacterInput) -> Result<RpCharacterInput, String> {
    let c = RpCharacterInput {
        name: input.name.trim().to_string(),
        tagline: input.tagline.trim().to_string(),
        avatar: input.avatar.trim().to_string(),
        description: input.description.trim().to_string(),
        personality: input.personality.trim().to_string(),
        scenario: input.scenario.trim().to_string(),
        first_mes: input.first_mes.trim().to_string(),
        first_mes_third: input.first_mes_third.trim().to_string(),
        alternate_greetings: input
            .alternate_greetings
            .iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect(),
        mes_example: input.mes_example.trim().to_string(),
        system_prompt: input.system_prompt.trim().to_string(),
        post_history_instructions: input.post_history_instructions.trim().to_string(),
        tags: input
            .tags
            .iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect(),
    };
    if c.name.is_empty() {
        return Err("请填写角色名".into());
    }
    if c.name.chars().count() > 40 {
        return Err("角色名最多 40 字".into());
    }
    if c.tagline.chars().count() > 120 {
        return Err("一句话简介最多 120 字".into());
    }
    let limit = 20000usize;
    let fields = [
        ("设定描述", c.description.chars().count()),
        ("性格", c.personality.chars().count()),
        ("场景", c.scenario.chars().count()),
        ("第一人称开场白", c.first_mes.chars().count()),
        ("第三人称开场白", c.first_mes_third.chars().count()),
        ("示例对话", c.mes_example.chars().count()),
        ("角色卡补充设定", c.system_prompt.chars().count()),
        ("补充要求", c.post_history_instructions.chars().count()),
    ];
    for (label, len) in fields {
        if len > limit {
            return Err(format!("{}最多 {} 字", label, limit));
        }
    }
    if c.alternate_greetings.iter().any(|g| g.chars().count() > limit) {
        return Err(format!("备选开场白每项最多 {} 字", limit));
    }
    if c.tags.len() > 20 {
        return Err("标签最多 20 个".into());
    }
    Ok(c)
}

pub fn list_rp_characters(conn: &Connection) -> Result<Vec<RpCharacter>, String> {
    let sql = format!("SELECT {} FROM rp_characters ORDER BY updated_at DESC, id DESC", RP_CHAR_COLS);
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], rp_char_from_row)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn get_rp_character(conn: &Connection, id: i64) -> Result<RpCharacter, String> {
    let sql = format!("SELECT {} FROM rp_characters WHERE id = ?1", RP_CHAR_COLS);
    conn.query_row(&sql, params![id], rp_char_from_row)
        .map_err(|_| "角色不存在".to_string())
}

pub fn create_rp_character(conn: &Connection, input: &RpCharacterInput) -> Result<RpCharacter, String> {
    let c = clean_rp_character_input(input)?;
    let now = now_ms();
    conn.execute(
        "INSERT INTO rp_characters (name, tagline, avatar, description, personality, scenario,
            first_mes, first_mes_third, alternate_greetings, mes_example, system_prompt,
            post_history_instructions, tags, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14)",
        params![
            c.name,
            c.tagline,
            c.avatar,
            c.description,
            c.personality,
            c.scenario,
            c.first_mes,
            c.first_mes_third,
            json_list(&c.alternate_greetings),
            c.mes_example,
            c.system_prompt,
            c.post_history_instructions,
            json_list(&c.tags),
            now
        ],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    get_rp_character(conn, id)
}

pub fn update_rp_character(
    conn: &Connection,
    id: i64,
    input: &RpCharacterInput,
) -> Result<RpCharacter, String> {
    let c = clean_rp_character_input(input)?;
    let changed = conn
        .execute(
            "UPDATE rp_characters SET name = ?1, tagline = ?2, avatar = ?3, description = ?4,
                personality = ?5, scenario = ?6, first_mes = ?7, first_mes_third = ?8,
                alternate_greetings = ?9, mes_example = ?10, system_prompt = ?11,
                post_history_instructions = ?12, tags = ?13, updated_at = ?14
             WHERE id = ?15",
            params![
                c.name,
                c.tagline,
                c.avatar,
                c.description,
                c.personality,
                c.scenario,
                c.first_mes,
                c.first_mes_third,
                json_list(&c.alternate_greetings),
                c.mes_example,
                c.system_prompt,
                c.post_history_instructions,
                json_list(&c.tags),
                now_ms(),
                id
            ],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("角色不存在".into());
    }
    get_rp_character(conn, id)
}

pub fn delete_rp_character(conn: &Connection, id: i64) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "DELETE FROM rp_messages WHERE session_id IN (SELECT id FROM rp_sessions WHERE character_id = ?1)",
        params![id],
    )
    .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM rp_sessions WHERE character_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    let changed = tx
        .execute("DELETE FROM rp_characters WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("角色不存在".into());
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn ensure_default_persona(conn: &Connection) -> Result<(), String> {
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM rp_personas WHERE is_default = 1",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if count == 0 {
        let now = now_ms();
        conn.execute(
            "INSERT INTO rp_personas (name, description, is_default, created_at, updated_at)
             VALUES (?1, '', 1, ?2, ?2)",
            params!["旅人", now],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn rp_persona_from_row(r: &rusqlite::Row) -> rusqlite::Result<RpPersona> {
    Ok(RpPersona {
        id: r.get(0)?,
        name: r.get(1)?,
        description: r.get(2)?,
        is_default: r.get::<_, i64>(3)? != 0,
        created_at: r.get(4)?,
        updated_at: r.get(5)?,
    })
}

pub fn get_rp_persona(conn: &Connection) -> Result<RpPersona, String> {
    ensure_default_persona(conn)?;
    conn.query_row(
        "SELECT id, name, description, is_default, created_at, updated_at
         FROM rp_personas WHERE is_default = 1 ORDER BY id LIMIT 1",
        [],
        rp_persona_from_row,
    )
    .map_err(|e| e.to_string())
}

pub fn update_rp_persona(
    conn: &Connection,
    name: &str,
    description: &str,
) -> Result<RpPersona, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("请填写你的名字".into());
    }
    if name.chars().count() > 40 {
        return Err("名字最多 40 字".into());
    }
    let description = description.trim();
    if description.chars().count() > 4000 {
        return Err("人设最多 4000 字".into());
    }
    ensure_default_persona(conn)?;
    conn.execute(
        "UPDATE rp_personas SET name = ?1, description = ?2, updated_at = ?3 WHERE is_default = 1",
        params![name, description, now_ms()],
    )
    .map_err(|e| e.to_string())?;
    get_rp_persona(conn)
}

fn rp_session_from_row(r: &rusqlite::Row) -> rusqlite::Result<RpSession> {
    let settings_raw: String = r.get(6)?;
    let settings: RpSessionSettings =
        serde_json::from_str(&settings_raw).unwrap_or_default();
    Ok(RpSession {
        id: r.get(0)?,
        character_id: r.get(1)?,
        persona_id: r.get(2)?,
        title: r.get(3)?,
        mode: r.get(4)?,
        project_id: r.get(5)?,
        settings,
        message_count: r.get(7)?,
        created_at: r.get(8)?,
        updated_at: r.get(9)?,
        last_message_at: r.get(10)?,
    })
}

fn validate_rp_settings(settings: &RpSessionSettings) -> Result<(), String> {
    if !settings.temperature.is_finite() || !(0.0..=2.0).contains(&settings.temperature) {
        return Err("温度需在 0～2 之间".into());
    }
    if !(64..=32768).contains(&settings.max_tokens) {
        return Err("最大输出需在 64～32768 之间".into());
    }
    if !(500..=60000).contains(&settings.context_chars) {
        return Err("带入上下文需在 500～60000 字之间".into());
    }
    Ok(())
}

fn default_rp_settings(conn: &Connection, mode: &str) -> RpSessionSettings {
    let max_tokens = raw_setting(conn, "llm_max_tokens")
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(2048)
        .clamp(64, 32768);
    RpSessionSettings {
        temperature: if mode == "third" { 0.8 } else { 0.85 },
        max_tokens,
        context_chars: 8000,
    }
}

pub fn get_rp_session(conn: &Connection, id: i64) -> Result<RpSession, String> {
    let sql = format!("{} WHERE s.id = ?1", RP_SESSION_SELECT);
    conn.query_row(&sql, params![id], rp_session_from_row)
        .map_err(|_| "会话不存在".to_string())
}

pub fn list_rp_sessions(
    conn: &Connection,
    character_id: Option<i64>,
) -> Result<Vec<RpSession>, String> {
    let sql = format!(
        "{} WHERE (?1 IS NULL OR s.character_id = ?1) ORDER BY s.last_message_at DESC, s.id DESC",
        RP_SESSION_SELECT
    );
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![character_id], rp_session_from_row)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn create_rp_session(
    conn: &Connection,
    character_id: i64,
    mode: &str,
    settings: Option<RpSessionSettings>,
    project_id: Option<i64>,
) -> Result<RpSession, String> {
    if mode != "first" && mode != "third" {
        return Err("视角无效".into());
    }
    let character = get_rp_character(conn, character_id)?;
    let persona = get_rp_persona(conn)?;
    let settings = match settings {
        Some(s) => {
            validate_rp_settings(&s)?;
            s
        }
        None => default_rp_settings(conn, mode),
    };
    let now = now_ms();
    let title = format!("与{}的对话", character.name);
    let settings_json = serde_json::to_string(&settings).map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO rp_sessions (character_id, persona_id, title, mode, project_id, settings,
            created_at, updated_at, last_message_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?7)",
        params![
            character_id,
            Some(persona.id),
            title,
            mode,
            project_id,
            settings_json,
            now
        ],
    )
    .map_err(|e| e.to_string())?;
    let session_id = conn.last_insert_rowid();

    let greeting = if mode == "third" {
        character.first_mes_third.trim()
    } else {
        character.first_mes.trim()
    };
    if !greeting.is_empty() {
        let rendered = crate::rp::apply_macros(greeting, &character.name, &persona.name, mode);
        if !rendered.trim().is_empty() {
            let swipes = json_list(&[rendered.clone()]);
            conn.execute(
                "INSERT INTO rp_messages (session_id, seq, role, speaker, content, swipes,
                    active_swipe, created_at, updated_at)
                 VALUES (?1, 1, 'assistant', ?2, ?3, ?4, 0, ?5, ?5)",
                params![session_id, character.name, rendered, swipes, now],
            )
            .map_err(|e| e.to_string())?;
        }
    }
    get_rp_session(conn, session_id)
}

pub fn rename_rp_session(conn: &Connection, id: i64, title: &str) -> Result<RpSession, String> {
    let title = title.trim();
    if title.is_empty() {
        return Err("请填写会话名".into());
    }
    if title.chars().count() > 40 {
        return Err("会话名最多 40 字".into());
    }
    let changed = conn
        .execute(
            "UPDATE rp_sessions SET title = ?1, updated_at = ?2 WHERE id = ?3",
            params![title, now_ms(), id],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("会话不存在".into());
    }
    get_rp_session(conn, id)
}

pub fn set_rp_session_settings(
    conn: &Connection,
    id: i64,
    settings: &RpSessionSettings,
) -> Result<RpSession, String> {
    validate_rp_settings(settings)?;
    let json = serde_json::to_string(settings).map_err(|e| e.to_string())?;
    let changed = conn
        .execute(
            "UPDATE rp_sessions SET settings = ?1, updated_at = ?2 WHERE id = ?3",
            params![json, now_ms(), id],
        )
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("会话不存在".into());
    }
    get_rp_session(conn, id)
}

pub fn delete_rp_session(conn: &Connection, id: i64) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM rp_messages WHERE session_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    let changed = tx
        .execute("DELETE FROM rp_sessions WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    if changed == 0 {
        return Err("会话不存在".into());
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

fn rp_message_from_row(r: &rusqlite::Row) -> rusqlite::Result<RpMessage> {
    let swipes_raw: String = r.get(6)?;
    Ok(RpMessage {
        id: r.get(0)?,
        session_id: r.get(1)?,
        seq: r.get(2)?,
        role: r.get(3)?,
        speaker: r.get(4)?,
        content: r.get(5)?,
        swipes: parse_json_list(&swipes_raw),
        active_swipe: r.get(7)?,
        created_at: r.get(8)?,
        updated_at: r.get(9)?,
    })
}

pub fn get_rp_message(conn: &Connection, id: i64) -> Result<RpMessage, String> {
    let sql = format!("SELECT {} FROM rp_messages WHERE id = ?1", RP_MESSAGE_COLS);
    conn.query_row(&sql, params![id], rp_message_from_row)
        .map_err(|_| "消息不存在".to_string())
}

pub fn list_rp_messages(
    conn: &Connection,
    session_id: i64,
    limit: Option<i64>,
) -> Result<Vec<RpMessage>, String> {
    get_rp_session(conn, session_id)?;
    let limit = limit.unwrap_or(300).clamp(1, 1000);
    let sql = format!(
        "SELECT {cols} FROM (SELECT {cols} FROM rp_messages WHERE session_id = ?1
            ORDER BY seq DESC, id DESC LIMIT ?2) ORDER BY seq ASC, id ASC",
        cols = RP_MESSAGE_COLS
    );
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![session_id, limit], rp_message_from_row)
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

fn next_rp_seq(conn: &Connection, session_id: i64) -> Result<i64, String> {
    conn.query_row(
        "SELECT COALESCE(MAX(seq), 0) + 1 FROM rp_messages WHERE session_id = ?1",
        params![session_id],
        |r| r.get(0),
    )
    .map_err(|e| e.to_string())
}

fn touch_rp_session(conn: &Connection, session_id: i64) -> Result<(), String> {
    let now = now_ms();
    conn.execute(
        "UPDATE rp_sessions SET updated_at = ?1, last_message_at = ?1 WHERE id = ?2",
        params![now, session_id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn clean_rp_message_content(content: &str) -> Result<String, String> {
    let content = content.trim().to_string();
    if content.is_empty() {
        return Err("消息内容不能为空".into());
    }
    if content.chars().count() > 50000 {
        return Err("单条消息最多 50000 字".into());
    }
    Ok(content)
}

pub fn add_rp_user_message(
    conn: &Connection,
    session_id: i64,
    content: &str,
    speaker: &str,
) -> Result<RpMessage, String> {
    get_rp_session(conn, session_id)?;
    let content = clean_rp_message_content(content)?;
    let now = now_ms();
    let seq = next_rp_seq(conn, session_id)?;
    let swipes = json_list(&[content.clone()]);
    conn.execute(
        "INSERT INTO rp_messages (session_id, seq, role, speaker, content, swipes,
            active_swipe, created_at, updated_at)
         VALUES (?1, ?2, 'user', ?3, ?4, ?5, 0, ?6, ?6)",
        params![session_id, seq, speaker.trim(), content, swipes, now],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    touch_rp_session(conn, session_id)?;
    get_rp_message(conn, id)
}

pub fn add_rp_assistant_message(
    conn: &Connection,
    session_id: i64,
    speaker: &str,
    content: &str,
) -> Result<RpMessage, String> {
    get_rp_session(conn, session_id)?;
    let content = clean_rp_message_content(content)?;
    let now = now_ms();
    let seq = next_rp_seq(conn, session_id)?;
    let swipes = json_list(&[content.clone()]);
    conn.execute(
        "INSERT INTO rp_messages (session_id, seq, role, speaker, content, swipes,
            active_swipe, created_at, updated_at)
         VALUES (?1, ?2, 'assistant', ?3, ?4, ?5, 0, ?6, ?6)",
        params![session_id, seq, speaker.trim(), content, swipes, now],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    touch_rp_session(conn, session_id)?;
    get_rp_message(conn, id)
}

/// Add a new variant to an assistant message and make it the active one.
pub fn append_rp_swipe(conn: &Connection, message_id: i64, content: &str) -> Result<RpMessage, String> {
    let msg = get_rp_message(conn, message_id)?;
    if msg.role != "assistant" {
        return Err("只有角色回复可以重新生成".into());
    }
    let content = clean_rp_message_content(content)?;
    let mut swipes = if msg.swipes.is_empty() {
        vec![msg.content.clone()]
    } else {
        msg.swipes.clone()
    };
    swipes.push(content.clone());
    let active = (swipes.len() - 1) as i64;
    conn.execute(
        "UPDATE rp_messages SET content = ?1, swipes = ?2, active_swipe = ?3, updated_at = ?4
         WHERE id = ?5",
        params![content, json_list(&swipes), active, now_ms(), message_id],
    )
    .map_err(|e| e.to_string())?;
    touch_rp_session(conn, msg.session_id)?;
    get_rp_message(conn, message_id)
}

pub fn update_rp_message(
    conn: &Connection,
    id: i64,
    content: &str,
) -> Result<RpMessage, String> {
    let msg = get_rp_message(conn, id)?;
    let content = clean_rp_message_content(content)?;
    let mut swipes = if msg.swipes.is_empty() {
        vec![msg.content.clone()]
    } else {
        msg.swipes.clone()
    };
    let active = msg.active_swipe.max(0) as usize;
    if active < swipes.len() {
        swipes[active] = content.clone();
    } else {
        swipes.push(content.clone());
    }
    let active_idx = if active < swipes.len() {
        active
    } else {
        swipes.len() - 1
    } as i64;
    conn.execute(
        "UPDATE rp_messages SET content = ?1, swipes = ?2, active_swipe = ?3, updated_at = ?4
         WHERE id = ?5",
        params![content, json_list(&swipes), active_idx, now_ms(), id],
    )
    .map_err(|e| e.to_string())?;
    touch_rp_session(conn, msg.session_id)?;
    get_rp_message(conn, id)
}

pub fn delete_rp_message(conn: &Connection, id: i64) -> Result<(), String> {
    let msg = get_rp_message(conn, id)?;
    conn.execute("DELETE FROM rp_messages WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    touch_rp_session(conn, msg.session_id)?;
    Ok(())
}

pub fn set_rp_swipe(conn: &Connection, id: i64, index: i64) -> Result<RpMessage, String> {
    let msg = get_rp_message(conn, id)?;
    let swipes = if msg.swipes.is_empty() {
        vec![msg.content.clone()]
    } else {
        msg.swipes.clone()
    };
    if index < 0 || index as usize >= swipes.len() {
        return Err("版本不存在".into());
    }
    let content = swipes[index as usize].clone();
    conn.execute(
        "UPDATE rp_messages SET content = ?1, swipes = ?2, active_swipe = ?3, updated_at = ?4
         WHERE id = ?5",
        params![content, json_list(&swipes), index, now_ms(), id],
    )
    .map_err(|e| e.to_string())?;
    get_rp_message(conn, id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    static SEQ: AtomicU64 = AtomicU64::new(0);

    fn temp_db() -> (Connection, std::path::PathBuf) {
        let mut p = std::env::temp_dir();
        p.push(format!(
            "moxu-test-{}-{}.db",
            now_ms(),
            SEQ.fetch_add(1, Ordering::Relaxed)
        ));
        let conn = open_and_init(&p).expect("init db");
        (conn, p)
    }

    #[test]
    fn seed_and_overview() {
        let (conn, path) = temp_db();
        let ov = get_overview(&conn, 1).unwrap();
        assert_eq!(ov.project.title, "雪满弓刀");
        assert_eq!(ov.chapters.len(), 5);
        assert!(ov.chapters[0].word_count > 100);
        assert!(ov.total_words > 0);
        let types = list_setting_types(&conn).unwrap();
        assert_eq!(types.len(), 5);
        assert_eq!(types[1].label, "文风");
        let items = list_setting_items(&conn, 1).unwrap();
        assert_eq!(items.len(), 11);
        assert_eq!(items[0].name, "谢无咎");
        assert_eq!(items.iter().filter(|i| i.type_key == "style").count(), 5);
        let ov2 = get_overview(&conn, 1).unwrap();
        assert_eq!(ov2.project.style_preset, "冷硬 · 短句");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn style_tab_is_protected_and_per_project() {
        let (conn, path) = temp_db();
        assert!(delete_setting_type(&conn, "char").is_err());
        assert!(delete_setting_type(&conn, "style").is_err());
        let p = set_project_style(&conn, 1, "细腻 · 长句").unwrap();
        assert_eq!(p.style_preset, "细腻 · 长句");
        assert!(set_project_style(&conn, 1, "不存在").is_err());
        // rename active style keeps it selected
        let style = list_setting_items(&conn, 1)
            .unwrap()
            .into_iter()
            .find(|i| i.name == "细腻 · 长句")
            .unwrap();
        update_setting_item(&conn, style.id, "style", "细腻 · 长句改", style.description.as_str()).unwrap();
        assert_eq!(get_overview(&conn, 1).unwrap().project.style_preset, "细腻 · 长句改");
        // delete active style falls back to another style
        delete_setting_item(&conn, style.id).unwrap();
        let active = get_overview(&conn, 1).unwrap().project.style_preset;
        assert!(!active.is_empty());
        assert_ne!(active, "细腻 · 长句改");
        // new project gets its own default styles & active style
        let np = create_project(&conn, "新书", "").unwrap();
        assert_eq!(np.style_preset, "冷硬 · 短句");
        assert_eq!(
            list_setting_items(&conn, np.id).unwrap().iter().filter(|i| i.type_key == "style").count(),
            5
        );
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn setting_type_and_item_crud() {
        let (conn, path) = temp_db();
        let t = add_setting_type(&conn, "事件").unwrap();
        let it = add_setting_item(&conn, 1, &t.key, "渡口夜谈", "").unwrap();
        assert_eq!(it.ava, "渡");
        let upd = update_setting_item(&conn, it.id, &t.key, "渡口夜话", "改过的描述").unwrap();
        assert_eq!(upd.name, "渡口夜话");
        assert_eq!(upd.description, "改过的描述");
        assert!(add_setting_item(&conn, 1, &t.key, "渡口夜话", "").is_err());
        delete_setting_type(&conn, &t.key).unwrap();
        assert!(list_setting_items(&conn, 1)
            .unwrap()
            .iter()
            .all(|i| i.type_key != t.key));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn save_chapter_and_export() {
        let (conn, path) = temp_db();
        let ov = get_overview(&conn, 1).unwrap();
        let ch1 = get_chapter(&conn, ov.chapters[0].id).unwrap();
        let wc = save_chapter_content(&conn, ch1.id, "第一段。\n\n第二段。").unwrap();
        assert_eq!(wc, 8);
        let created = create_chapter(&conn, ov.project.id, "新章").unwrap();
        assert_eq!(created.idx, 6);
        // delete middle chapter 2 → remaining renumber sequentially, later chapters shifted
        delete_chapter(&conn, ov.chapters[1].id).unwrap();
        let after = get_overview(&conn, ov.project.id).unwrap();
        assert_eq!(after.chapters.len(), 5);
        assert_eq!(after.chapters[0].idx, 1);
        assert_eq!(after.chapters[1].title, "旧债");
        assert_eq!(after.chapters[1].idx, 2);
        assert_eq!(after.chapters.last().unwrap().idx, 5);
        assert!(delete_chapter(&conn, 999_999).is_err());
        let (text, title) = export_book(&conn, ov.project.id, "txt").unwrap();
        assert_eq!(title, "雪满弓刀");
        assert!(text.contains("第一段"));
        assert!(text.contains("新章"));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn project_crud() {
        let (conn, path) = temp_db();
        let before = list_projects(&conn).unwrap();
        assert_eq!(before.len(), 1);
        let created = create_project(&conn, "新书", "作者甲").unwrap();
        assert_eq!(created.title, "新书");
        let list = list_projects(&conn).unwrap();
        assert_eq!(list.len(), 2);
        let summary = list.iter().find(|p| p.id == created.id).unwrap();
        assert_eq!(summary.chapter_count, 1);
        assert_eq!(summary.total_words, 0);
        // new project has its own chapter and setting namespace
        let ov = get_overview(&conn, created.id).unwrap();
        assert_eq!(ov.chapters.len(), 1);
        assert_eq!(ov.chapters[0].title, "开篇");
        assert_eq!(list_setting_items(&conn, created.id).unwrap().len(), 5);
        assert_eq!(list_setting_items(&conn, 1).unwrap().len(), 11);
        let updated = update_project(&conn, created.id, "新书改名", "").unwrap();
        assert_eq!(updated.title, "新书改名");
        assert_eq!(updated.author, "");
        assert!(create_project(&conn, "  ", "").is_err());
        delete_project(&conn, created.id).unwrap();
        assert_eq!(list_projects(&conn).unwrap().len(), 1);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn chapter_outline_roundtrip_and_validation() {
        let (conn, path) = temp_db();
        let ch = get_chapter(&conn, 1).unwrap();
        assert_eq!(ch.outline, "");
        update_chapter_meta(&conn, 1, "雪夜渡口改", "- 归乡\n- 灯还亮着", "draft").unwrap();
        let ch2 = get_chapter(&conn, 1).unwrap();
        assert_eq!(ch2.title, "雪夜渡口改");
        assert_eq!(ch2.outline, "- 归乡\n- 灯还亮着");
        assert_eq!(ch2.status, "draft");
        assert_eq!(get_overview(&conn, 1).unwrap().chapters[0].outline, "- 归乡\n- 灯还亮着");
        assert!(update_chapter_meta(&conn, 1, "  ", "", "todo").is_err());
        assert!(update_chapter_meta(&conn, 1, "标题", "", "bad").is_err());
        let too_long = "- ".repeat(2001);
        assert!(update_chapter_meta(&conn, 1, "标题", &too_long, "todo").is_err());
        assert!(update_chapter_meta(&conn, 999_999, "标题", "", "todo").is_err());
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn system_prompt_roundtrip_and_limit() {
        let (conn, path) = temp_db();
        assert_eq!(get_system_prompt(&conn, 1).unwrap(), "");
        set_system_prompt(&conn, 1, "  你是一位武侠小说家。\n保留古意。  ").unwrap();
        assert_eq!(
            get_system_prompt(&conn, 1).unwrap(),
            "你是一位武侠小说家。\n保留古意。"
        );
        // per project, not global
        let np = create_project(&conn, "另一本", "").unwrap();
        assert_eq!(get_system_prompt(&conn, np.id).unwrap(), "");
        let too_long = "字".repeat(4001);
        assert!(set_system_prompt(&conn, 1, &too_long).is_err());
        assert!(set_system_prompt(&conn, 999_999, "x").is_err());
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn gen_words_roundtrip_bounds_and_per_project() {
        let (conn, path) = temp_db();
        assert_eq!(get_gen_words(&conn, 1).unwrap(), GEN_WORDS_DEFAULT);
        assert_eq!(get_overview(&conn, 1).unwrap().project.gen_words, GEN_WORDS_DEFAULT);

        assert_eq!(set_gen_words(&conn, 1, 650).unwrap(), 650);
        assert_eq!(get_gen_words(&conn, 1).unwrap(), 650);
        assert_eq!(get_overview(&conn, 1).unwrap().project.gen_words, 650);

        // per project, not global
        let np = create_project(&conn, "另一本", "").unwrap();
        assert_eq!(np.gen_words, GEN_WORDS_DEFAULT);
        assert_eq!(get_gen_words(&conn, np.id).unwrap(), GEN_WORDS_DEFAULT);

        // bounds 100..=1500
        assert!(set_gen_words(&conn, 1, 99).is_err());
        assert!(set_gen_words(&conn, 1, 1501).is_err());
        assert_eq!(set_gen_words(&conn, 1, 100).unwrap(), 100);
        assert_eq!(set_gen_words(&conn, 1, 1500).unwrap(), 1500);
        assert!(set_gen_words(&conn, 999_999, 300).is_err());
        assert_eq!(get_gen_words(&conn, 1).unwrap(), 1500);
        let _ = std::fs::remove_file(&path);
    }

    fn sample_char(name: &str) -> RpCharacterInput {
        RpCharacterInput {
            name: name.into(),
            tagline: "落魄剑客".into(),
            description: "寡言，左手有旧伤。".into(),
            first_mes: "{{char}}看了{{user}}一眼。".into(),
            first_mes_third: "{{char}}抬眼看了看河面。".into(),
            ..Default::default()
        }
    }

    #[test]
    fn rp_character_validation_and_crud() {
        let (conn, path) = temp_db();
        let persona = get_rp_persona(&conn).unwrap();
        assert_eq!(persona.name, "旅人");

        assert!(create_rp_character(&conn, &sample_char("  ")).is_err());
        let created = create_rp_character(&conn, &sample_char("谢无咎")).unwrap();
        assert_eq!(created.name, "谢无咎");
        assert_eq!(created.description, "寡言，左手有旧伤。");
        assert_eq!(list_rp_characters(&conn).unwrap().len(), 1);

        let mut edited = sample_char("谢无咎");
        edited.tagline = "归乡的剑客".into();
        edited.tags = vec!["武侠".into(), "".into()];
        let updated = update_rp_character(&conn, created.id, &edited).unwrap();
        assert_eq!(updated.tagline, "归乡的剑客");
        assert_eq!(updated.tags, vec!["武侠".to_string()]);

        let p = update_rp_persona(&conn, "沈青", "过路的旅人").unwrap();
        assert_eq!(p.name, "沈青");
        assert!(update_rp_persona(&conn, "  ", "").is_err());

        delete_rp_character(&conn, created.id).unwrap();
        assert!(list_rp_characters(&conn).unwrap().is_empty());
        assert!(get_rp_character(&conn, created.id).is_err());
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn rp_sessions_greetings_and_swipes() {
        let (conn, path) = temp_db();
        update_rp_persona(&conn, "沈青", "").unwrap();
        let ch = create_rp_character(&conn, &sample_char("谢无咎")).unwrap();

        // first-person session receives a macro-rendered greeting
        let first = create_rp_session(&conn, ch.id, "first", None, None).unwrap();
        assert_eq!(first.mode, "first");
        assert_eq!(first.message_count, 1);
        let msgs = list_rp_messages(&conn, first.id, None).unwrap();
        assert_eq!(msgs.len(), 1);
        assert_eq!(msgs[0].role, "assistant");
        assert_eq!(msgs[0].content, "谢无咎看了你一眼。");
        assert_eq!(msgs[0].speaker, "谢无咎");

        // third-person session uses its own greeting and persona name for {{user}}
        let third = create_rp_session(&conn, ch.id, "third", None, None).unwrap();
        let third_msgs = list_rp_messages(&conn, third.id, None).unwrap();
        assert_eq!(third_msgs[0].content, "谢无咎抬眼看了看河面。");

        // character without a third-person greeting starts blank
        let mut plain = sample_char("路人");
        plain.first_mes = "".into();
        plain.first_mes_third = "".into();
        let ch2 = create_rp_character(&conn, &plain).unwrap();
        let blank = create_rp_session(&conn, ch2.id, "third", None, None).unwrap();
        assert_eq!(blank.message_count, 0);
        assert!(list_rp_messages(&conn, blank.id, None).unwrap().is_empty());

        // invalid mode / character
        assert!(create_rp_session(&conn, ch.id, "second", None, None).is_err());
        assert!(create_rp_session(&conn, 999_999, "first", None, None).is_err());

        // user + assistant messages
        let um = add_rp_user_message(&conn, first.id, "我把斗笠压低：「还通船吗？」", "沈青").unwrap();
        assert_eq!(um.role, "user");
        assert_eq!(um.seq, 2);
        assert_eq!(um.swipes, vec!["我把斗笠压低：「还通船吗？」".to_string()]);
        let am = add_rp_assistant_message(&conn, first.id, "谢无咎", "再往前，就没有渡口了。").unwrap();
        assert_eq!(am.seq, 3);

        // regenerate → swipe appended and active
        let sw = append_rp_swipe(&conn, am.id, "他没有回头。").unwrap();
        assert_eq!(sw.swipes.len(), 2);
        assert_eq!(sw.active_swipe, 1);
        assert_eq!(sw.content, "他没有回头。");
        assert_eq!(set_rp_swipe(&conn, am.id, 0).unwrap().content, "再往前，就没有渡口了。");
        assert!(set_rp_swipe(&conn, am.id, 5).is_err());

        // editing changes only the active variant
        let ed = update_rp_message(&conn, am.id, "他回头看了你一眼。").unwrap();
        assert_eq!(ed.swipes[0], "他回头看了你一眼。");
        assert_eq!(ed.swipes[1], "他没有回头。");
        assert_eq!(ed.content, "他回头看了你一眼。");

        // rename + settings validation
        assert_eq!(rename_rp_session(&conn, first.id, "渡口试谈").unwrap().title, "渡口试谈");
        assert!(rename_rp_session(&conn, first.id, "  ").is_err());
        let mut bad = RpSessionSettings::default();
        bad.temperature = 3.0;
        assert!(set_rp_session_settings(&conn, first.id, &bad).is_err());
        let mut good = RpSessionSettings::default();
        good.temperature = 0.5;
        assert_eq!(set_rp_session_settings(&conn, first.id, &good).unwrap().settings.temperature, 0.5);

        // delete message / session / character cleanup
        delete_rp_message(&conn, um.id).unwrap();
        assert_eq!(list_rp_messages(&conn, first.id, None).unwrap().len(), 2);
        assert_eq!(list_rp_sessions(&conn, Some(ch.id)).unwrap().len(), 2);
        delete_rp_session(&conn, third.id).unwrap();
        assert_eq!(list_rp_sessions(&conn, Some(ch.id)).unwrap().len(), 1);
        assert_eq!(list_rp_sessions(&conn, None).unwrap().len(), 2);
        delete_rp_character(&conn, ch.id).unwrap();
        assert_eq!(list_rp_sessions(&conn, None).unwrap().len(), 1);
        assert!(get_rp_session(&conn, first.id).is_err());
        assert!(list_rp_messages(&conn, first.id, None).is_err());
        delete_rp_character(&conn, ch2.id).unwrap();
        assert!(list_rp_sessions(&conn, None).unwrap().is_empty());
        let _ = std::fs::remove_file(&path);
    }
}
