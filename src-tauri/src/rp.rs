use serde::Deserialize;
use serde_json::Value;

use crate::models::*;

/// Output of the role-play prompt assembler.
#[derive(Debug, Clone)]
pub struct RpPrompt {
    pub messages: Vec<ChatMessage>,
    /// Number of history messages that were included.
    pub kept: usize,
    /// Number of oldest history messages dropped to fit the budget.
    pub dropped: usize,
    /// Approximate characters sent (system + history).
    pub used_chars: usize,
}

/// Replace the two basic macros. In third-person sessions `{{user}}` is the
/// user's persona name; in first-person it reads as "你".
pub fn apply_macros(text: &str, char_name: &str, user_name: &str, mode: &str) -> String {
    let char_token = if char_name.trim().is_empty() {
        "角色"
    } else {
        char_name.trim()
    };
    let user_token = if mode == "first" {
        "你".to_string()
    } else if user_name.trim().is_empty() {
        "旅人".to_string()
    } else {
        user_name.trim().to_string()
    };
    text.replace("{{char}}", char_token)
        .replace("{{user}}", &user_token)
}

fn push_section(out: &mut String, title: &str, body: &str) {
    let body = body.trim();
    if body.is_empty() {
        return;
    }
    out.push_str(&format!("\n【{}】\n{}\n", title, body));
}

fn build_system(character: &RpCharacter, persona: &RpPersona, mode: &str) -> String {
    let char_name = {
        let n = character.name.trim();
        if n.is_empty() {
            "角色"
        } else {
            n
        }
    };
    let user_name = {
        let n = persona.name.trim();
        if n.is_empty() {
            "旅人"
        } else {
            n
        }
    };
    let description = apply_macros(character.description.trim(), char_name, user_name, mode);
    let personality = apply_macros(character.personality.trim(), char_name, user_name, mode);
    let scenario = apply_macros(character.scenario.trim(), char_name, user_name, mode);
    let persona_desc = apply_macros(persona.description.trim(), char_name, user_name, mode);
    let mes_example = apply_macros(character.mes_example.trim(), char_name, user_name, mode);
    let system_prompt = apply_macros(character.system_prompt.trim(), char_name, user_name, mode);
    let post_history = apply_macros(
        character.post_history_instructions.trim(),
        char_name,
        user_name,
        mode,
    );
    let description = description.trim();
    let personality = personality.trim();
    let scenario = scenario.trim();
    let persona_desc = persona_desc.trim();
    let mes_example = mes_example.trim();
    let system_prompt = system_prompt.trim();
    let post_history = post_history.trim();

    let mut out = String::new();
    if mode == "third" {
        out.push_str(&format!(
            "你正在与用户共同创作一段第三人称互动小说。用户负责其角色「{}」，你负责饰演「{}」、其他角色（NPC）与场景。\n",
            user_name, char_name
        ));
    } else {
        out.push_str(&format!(
            "你正在进行一场沉浸式角色扮演。你扮演「{}」，用户扮演「{}」。\n",
            char_name, user_name
        ));
    }

    // Character card blocks
    out.push_str(&format!("\n【角色：{}】\n", char_name));
    if description.is_empty() && personality.is_empty() && scenario.is_empty() {
        out.push_str("（暂无详细设定，请依据名字与对话合理塑造一个稳定、有辨识度的角色。）\n");
    } else {
        if !description.is_empty() {
            out.push_str(description);
            out.push('\n');
        }
        if !personality.is_empty() {
            out.push_str(&format!("性格：{}\n", personality));
        }
        if !scenario.is_empty() {
            out.push_str(&format!("场景：{}\n", scenario));
        }
    }

    // User persona block
    out.push_str(&format!("\n【用户的角色：{}】\n", user_name));
    if persona_desc.is_empty() {
        out.push_str("（用户未填写额外设定。）\n");
    } else {
        out.push_str(persona_desc);
        out.push('\n');
    }

    push_section(&mut out, "对话示例", mes_example);
    push_section(&mut out, "角色卡补充设定", system_prompt);
    push_section(&mut out, "补充要求", post_history);

    if mode == "third" {
        out.push_str(&format!(
            "\n【写作规则】\n1. 全程使用第三人称叙述，用名字指代「{char}」与「{user}」，不要用“你”或“我”直接称呼任何一方。\n2. 用户的消息描述其角色「{user}」的言行；你只续写这些言行带来的结果、环境变化、配角与「{char}」的反应。\n3. 不要替「{user}」说话、行动、做决定或写心理；若用户消息中出现第一人称“我”，理解为在扮演「{user}」。\n4. 保持角色设定和前后文一致，用小说笔法把动作、神态、对白与环境自然融合。\n5. 每次回复约 300～500 字；只输出正文，不要标题、序号、解释或 Markdown 标记。\n",
            char = char_name,
            user = user_name
        ));
    } else {
        out.push_str(&format!(
            "\n【扮演规则】\n1. 始终以「{char}」的身份回应，用“你”称呼用户；只描写「{char}」的言行、神态及必要的环境与配角。\n2. 不要替用户说话、行动或做决定，不要把用户的内心活动写成既定事实；给用户留出回应的空间。\n3. 保持角色设定和前后文一致，不跳出角色，不解释规则，也不要替用户推进其未授权的行动。\n4. 每次回复约 200～400 字，推进互动；只输出正文，不要标题、序号、解释或 Markdown 标记。\n",
            char = char_name
        ));
    }
    out
}

/// Assemble the chat-completions message list for a role-play turn.
///
/// `messages` is the session history (optionally without the message being
/// regenerated). Dropped history is counted for the UI hint.
pub fn build_prompt(
    character: &RpCharacter,
    persona: &RpPersona,
    session: &RpSession,
    messages: &[RpMessage],
    settings: &RpSessionSettings,
) -> RpPrompt {
    let mode = if session.mode == "third" { "third" } else { "first" };
    let system_text = build_system(character, persona, mode);
    let system_chars = system_text.chars().count();
    let budget = settings.context_chars.max(500) as usize;

    let mut sorted: Vec<&RpMessage> = messages
        .iter()
        .filter(|m| {
            (m.role == "user" || m.role == "assistant") && !m.content.trim().is_empty()
        })
        .collect();
    sorted.sort_by_key(|m| (m.seq, m.id));

    let mut history: Vec<(String, String)> = sorted
        .iter()
        .map(|m| (m.role.clone(), m.content.trim().to_string()))
        .collect();

    let mut history_chars: usize = history.iter().map(|(_, c)| c.chars().count()).sum();
    let available = budget.saturating_sub(system_chars);
    let mut dropped = 0usize;
    // Always keep at least the latest message (usually the user's input).
    while history_chars > available && history.len() > 1 {
        let (_, removed) = history.remove(0);
        history_chars = history_chars.saturating_sub(removed.chars().count());
        dropped += 1;
    }
    let kept = history.len();

    let mut chat: Vec<ChatMessage> = vec![ChatMessage {
        role: "system".into(),
        content: system_text,
    }];

    // Merge consecutive messages with the same role (some endpoints require
    // strict user/assistant alternation).
    for (role, content) in history {
        if let Some(last) = chat.last_mut() {
            if last.role == role {
                last.content.push_str("\n\n");
                last.content.push_str(&content);
                continue;
            }
        }
        chat.push(ChatMessage { role, content });
    }

    let used_chars: usize = chat.iter().map(|m| m.content.chars().count()).sum();

    RpPrompt {
        messages: chat,
        kept,
        dropped,
        used_chars,
    }
}

/* ---------------- AI character generation ---------------- */

fn generation_system_prompt() -> &'static str {
    "你是一位擅长设计角色扮演角色的中文角色卡作者。请根据用户的描述，创作一张完整、有辨识度、可直接用于第一人称与第三人称扮演的角色卡。\n\n要求：\n1. 只输出一个 JSON 对象，不要输出任何解释、前后缀或 Markdown 代码块围栏。\n2. JSON 字段（全部使用 camelCase，必须全部出现）：\n- name：角色名，2～8 个汉字为宜，最多 40 字\n- tagline：一句话简介，最多 120 字\n- description：设定描述，写清身份、经历、外貌、说话方式、习惯动作、与玩家的关系，150～400 字\n- personality：性格关键词或短句，最多 60 字\n- scenario：初始场景，用一句简短的话交代时间、地点与氛围\n- firstMes：第一人称开场白，用“你”称呼玩家，描写角色的动作、环境与第一句台词，120～250 字\n- firstMesThird：第三人称开场白，用角色名与 {{user}} 作第三人称叙述，120～250 字\n- mesExample：示例对话，2～3 轮，每行以“用户：”或“角色：”开头，用 {{user}} / {{char}} 指代双方\n- tags：3～5 个中文标签组成的字符串数组\n3. firstMes 与 firstMesThird 必须是两个不同视角的完整开场，不要互相照抄；要有画面感，避免空泛的形容词堆砌。\n4. 在 firstMesThird、mesExample 中使用 {{char}} 指代角色名、{{user}} 指代玩家名；在 firstMes 中用“你”指代玩家。\n5. 角色设定中不要替玩家做决定，也不要提及“AI”“模型”“提示词”。\n6. 所有内容使用简体中文。"
}

/// Messages for one-shot character card generation from a free-form prompt.
pub fn build_generation_messages(prompt: &str) -> Vec<ChatMessage> {
    vec![
        ChatMessage {
            role: "system".into(),
            content: generation_system_prompt().to_string(),
        },
        ChatMessage {
            role: "user".into(),
            content: format!("角色描述：\n{}\n\n请生成完整的角色卡 JSON。", prompt.trim()),
        },
    ]
}

fn truncate_chars(s: &str, max: usize) -> String {
    let s = s.trim();
    if s.chars().count() <= max {
        s.to_string()
    } else {
        s.chars().take(max).collect()
    }
}

fn pick_str(obj: &serde_json::Map<String, Value>, keys: &[&str]) -> String {
    for k in keys {
        if let Some(s) = obj.get(*k).and_then(|v| v.as_str()) {
            let t = s.trim();
            if !t.is_empty() {
                return t.to_string();
            }
        }
    }
    String::new()
}

fn parse_tags(v: Option<&Value>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut push = |raw: &str| {
        let t = truncate_chars(raw, 20);
        if !t.is_empty() && !out.iter().any(|x| x == &t) && out.len() < 20 {
            out.push(t);
        }
    };
    if let Some(val) = v {
        if let Some(arr) = val.as_array() {
            for item in arr {
                if let Some(s) = item.as_str() {
                    push(s);
                }
            }
        } else if let Some(s) = val.as_str() {
            for part in s.split(|c| c == ',' || c == '，' || c == '、' || c == '/') {
                push(part);
            }
        }
    }
    out
}

/// Parse and normalise the JSON returned by the model into a character draft.
/// Tolerates code fences, surrounding prose, snake_case keys and nested
/// `data` / `character` wrappers; clamps overlong values instead of failing.
pub fn parse_generated_character(raw: &str) -> Result<RpCharacterInput, String> {
    let text = raw.trim().trim_start_matches('\u{feff}');
    let start = text
        .find('{')
        .ok_or_else(|| "AI 没有返回有效的角色数据，请重试".to_string())?;
    let mut de = serde_json::Deserializer::from_str(&text[start..]);
    let value = Value::deserialize(&mut de)
        .map_err(|_| "AI 返回的数据格式无法解析，请重试".to_string())?;
    let root = value
        .as_object()
        .ok_or_else(|| "AI 返回的数据格式无法解析，请重试".to_string())?;

    // Some models wrap the card as {"data": {...}} or {"character": {...}}.
    let mut obj = root;
    for key in ["character", "data", "card", "result"] {
        if pick_str(obj, &["name", "char_name", "charName"]).is_empty() {
            if let Some(inner) = obj.get(key).and_then(|v| v.as_object()) {
                obj = inner;
            }
        }
    }

    let name = truncate_chars(&pick_str(obj, &["name", "char_name", "charName"]), 40);
    if name.is_empty() {
        return Err("AI 没有返回角色名，请重试".into());
    }
    let tagline = truncate_chars(
        &pick_str(obj, &["tagline", "oneLiner", "one_liner", "summary", "brief"]),
        120,
    );
    let description = truncate_chars(&pick_str(obj, &["description", "desc"]), 20000);
    let personality = truncate_chars(&pick_str(obj, &["personality"]), 20000);
    let scenario = truncate_chars(&pick_str(obj, &["scenario", "scene"]), 20000);
    let first_mes = truncate_chars(
        &pick_str(obj, &["firstMes", "first_mes", "greeting"]),
        20000,
    );
    let first_mes_third = truncate_chars(
        &pick_str(
            obj,
            &["firstMesThird", "first_mes_third", "greeting_third", "greetingThird"],
        ),
        20000,
    );
    let mes_example = truncate_chars(
        &pick_str(
            obj,
            &["mesExample", "mes_example", "exampleDialogue", "example_dialogue"],
        ),
        20000,
    );
    let system_prompt = truncate_chars(&pick_str(obj, &["systemPrompt", "system_prompt"]), 20000);
    let post_history_instructions = truncate_chars(
        &pick_str(
            obj,
            &["postHistoryInstructions", "post_history_instructions"],
        ),
        20000,
    );
    let tags = parse_tags(obj.get("tags"));

    Ok(RpCharacterInput {
        name,
        tagline,
        avatar: String::new(),
        description,
        personality,
        scenario,
        first_mes,
        first_mes_third,
        alternate_greetings: vec![],
        mes_example,
        system_prompt,
        post_history_instructions,
        tags,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn character() -> RpCharacter {
        RpCharacter {
            id: 1,
            name: "谢无咎".into(),
            tagline: "落魄剑客".into(),
            avatar: "谢".into(),
            description: "落魄剑客，三年前离乡。".into(),
            personality: "寡言，克制".into(),
            scenario: "雪夜渡口".into(),
            first_mes: "雪落在旧蓑衣上。".into(),
            first_mes_third: "雪落在旧蓑衣上，谢无咎按了按斗笠。".into(),
            alternate_greetings: vec![],
            mes_example: "<START>\n{{user}}: 还通船吗？\n{{char}}: 再往前，就没有渡口了。".into(),
            system_prompt: "不要现代口语。".into(),
            post_history_instructions: String::new(),
            tags: vec![],
            created_at: 0,
            updated_at: 0,
        }
    }

    fn persona() -> RpPersona {
        RpPersona {
            id: 1,
            name: "沈青".into(),
            description: "过路的旅人，佩一柄旧剑。".into(),
            is_default: true,
            created_at: 0,
            updated_at: 0,
        }
    }

    fn session(mode: &str) -> RpSession {
        RpSession {
            id: 1,
            character_id: 1,
            persona_id: Some(1),
            title: "与谢无咎的对话".into(),
            mode: mode.into(),
            project_id: None,
            settings: RpSessionSettings::default(),
            message_count: 0,
            created_at: 0,
            updated_at: 0,
            last_message_at: 0,
        }
    }

    fn msg(id: i64, role: &str, content: &str) -> RpMessage {
        RpMessage {
            id,
            session_id: 1,
            seq: id,
            role: role.into(),
            speaker: String::new(),
            content: content.into(),
            swipes: vec![content.into()],
            active_swipe: 0,
            created_at: 0,
            updated_at: 0,
        }
    }

    #[test]
    fn macros_follow_mode() {
        assert_eq!(
            apply_macros("{{char}}看着{{user}}", "谢无咎", "沈青", "first"),
            "谢无咎看着你"
        );
        assert_eq!(
            apply_macros("{{char}}看着{{user}}", "谢无咎", "沈青", "third"),
            "谢无咎看着沈青"
        );
        assert_eq!(
            apply_macros("{{char}}", " ", "", "third"),
            "角色"
        );
    }

    #[test]
    fn first_person_prompt_has_character_and_stay_in_role_rules() {
        let ch = character();
        let p = persona();
        let s = session("first");
        let history = vec![
            msg(1, "assistant", "雪落在旧蓑衣上。"),
            msg(2, "user", "我把斗笠压低：「还通船吗？」"),
        ];
        let built = build_prompt(&ch, &p, &s, &history, &s.settings);
        let system = &built.messages[0].content;
        assert_eq!(built.messages[0].role, "system");
        assert!(system.contains("你扮演「谢无咎」"));
        assert!(system.contains("用“你”称呼用户"));
        assert!(system.contains("不要替用户说话"));
        assert!(system.contains("落魄剑客"));
        assert!(system.contains("沈青"));
        assert!(system.contains("不要现代口语"));
        assert!(!system.contains("{{char}}"));
        assert!(!system.contains("{{user}}"));
        // history order preserved, greeting as assistant then user
        assert_eq!(built.messages[1].role, "assistant");
        assert_eq!(built.messages[2].role, "user");
        assert!(built.messages[2].content.contains("还通船吗"));
        assert_eq!(built.kept, 2);
        assert_eq!(built.dropped, 0);
    }

    #[test]
    fn third_person_prompt_uses_names_and_forbids_second_person() {
        let ch = character();
        let p = persona();
        let s = session("third");
        let history = vec![msg(1, "user", "谢无咎把斗笠压低，问船家还通不通船。")];
        let built = build_prompt(&ch, &p, &s, &history, &s.settings);
        let system = &built.messages[0].content;
        assert!(system.contains("第三人称互动小说"));
        assert!(system.contains("用户负责其角色「沈青」"));
        assert!(system.contains("不要用“你”或“我”直接称呼任何一方"));
        assert!(system.contains("不要替「沈青」说话"));
        assert!(system.contains("若用户消息中出现第一人称"));
        assert_eq!(built.messages.len(), 2);
        assert_eq!(built.messages[1].role, "user");
    }

    #[test]
    fn consecutive_same_role_messages_are_merged() {
        let ch = character();
        let p = persona();
        let s = session("first");
        let history = vec![
            msg(1, "assistant", "开场。"),
            msg(2, "user", "第一句"),
            msg(3, "user", "第二句"),
            msg(4, "assistant", "回应。"),
            msg(5, "user", "最后一句"),
        ];
        let built = build_prompt(&ch, &p, &s, &history, &s.settings);
        // system + assistant + merged user + assistant + user
        assert_eq!(built.messages.len(), 5);
        assert_eq!(built.messages[1].role, "assistant");
        assert_eq!(built.messages[2].role, "user");
        assert_eq!(built.messages[2].content, "第一句\n\n第二句");
        assert_eq!(built.messages[4].role, "user");
        assert_eq!(built.kept, 5);
    }

    #[test]
    fn trimming_drops_oldest_and_always_keeps_latest_user_message() {
        let ch = character();
        let p = persona();
        let mut s = session("first");
        s.settings.context_chars = 700;
        let long = "旧".repeat(600);
        let history = vec![
            msg(1, "assistant", &long),
            msg(2, "user", &long),
            msg(3, "assistant", &long),
            msg(4, "user", "这是最新的一句。"),
        ];
        let built = build_prompt(&ch, &p, &s, &history, &s.settings);
        assert!(built.dropped >= 1);
        assert_eq!(built.kept + built.dropped, 4);
        assert_eq!(built.kept, 1);
        let last = built.messages.last().unwrap();
        assert_eq!(last.role, "user");
        assert_eq!(last.content, "这是最新的一句。");
        // dropped older content is not present
        assert!(!built.messages.iter().any(|m| m.content.contains("旧旧旧旧旧")));
    }

    #[test]
    fn oversized_single_message_is_kept_and_reported() {
        let ch = character();
        let p = persona();
        let mut s = session("first");
        s.settings.context_chars = 500;
        let huge = "长".repeat(2000);
        let history = vec![msg(1, "user", &huge)];
        let built = build_prompt(&ch, &p, &s, &history, &s.settings);
        assert_eq!(built.kept, 1);
        assert!(built.used_chars > 500);
        assert_eq!(built.messages.len(), 2);
    }

    #[test]
    fn generation_messages_include_prompt_and_schema() {
        let msgs = build_generation_messages("  雪夜里守渡口的落魄剑客  ");
        assert_eq!(msgs.len(), 2);
        assert_eq!(msgs[0].role, "system");
        assert!(msgs[0].content.contains("只输出一个 JSON"));
        for key in [
            "name",
            "tagline",
            "description",
            "personality",
            "scenario",
            "firstMes",
            "firstMesThird",
            "mesExample",
            "tags",
        ] {
            assert!(msgs[0].content.contains(key), "missing schema key {key}");
        }
        assert_eq!(msgs[1].role, "user");
        assert!(msgs[1].content.contains("雪夜里守渡口的落魄剑客"));
    }

    #[test]
    fn parse_generated_character_tolerates_fences_and_prose() {
        let raw = r#"好的，这是角色卡：
```json
{
  "name": "谢无咎",
  "tagline": "雪夜渡口的落魄剑客",
  "description": "三年前离乡，左手虎口有旧伤。",
  "personality": "寡言、克制",
  "scenario": "雪夜 · 渡口石阶",
  "firstMes": "雪落在旧蓑衣上，他抬眼看了看你：「还过河吗？」",
  "firstMesThird": "雪落在旧蓑衣上，{{char}}看了看{{user}}。",
  "mesExample": "用户：还通船吗？\n角色：再往前，就没有渡口了。",
  "tags": ["武侠", "古风", "武侠", ""]
}
```
希望你喜欢。"#;
        let c = parse_generated_character(raw).unwrap();
        assert_eq!(c.name, "谢无咎");
        assert_eq!(c.tagline, "雪夜渡口的落魄剑客");
        assert!(c.first_mes.contains("你"));
        assert!(c.first_mes_third.contains("{{char}}"));
        assert!(c.mes_example.contains("没有渡口"));
        assert_eq!(c.tags, vec!["武侠".to_string(), "古风".to_string()]);
        assert!(c.alternate_greetings.is_empty());
    }

    #[test]
    fn parse_generated_character_accepts_snake_case_and_nested_wrapper() {
        let raw = r#"{
          "data": {
            "char_name": "阿蘅",
            "first_mes": "她慢慢擦着杯子，抬眼看你。",
            "first_mes_third": "{{char}}慢慢擦着杯子，抬眼看{{user}}。",
            "mes_example": "用户：来壶酒。\n角色：坐吧，酒温着。",
            "tags": "酒肆, 掌柜，古风"
          }
        }"#;
        let c = parse_generated_character(raw).unwrap();
        assert_eq!(c.name, "阿蘅");
        assert_eq!(c.first_mes, "她慢慢擦着杯子，抬眼看你。");
        assert_eq!(c.first_mes_third, "{{char}}慢慢擦着杯子，抬眼看{{user}}。");
        assert_eq!(c.tags, vec!["酒肆", "掌柜", "古风"]);
    }

    #[test]
    fn parse_generated_character_truncates_and_validates() {
        let name = "名".repeat(80);
        let raw = format!(
            r#"{{"name":"{name}","tagline":"{}","tags":["{}"]}}"#,
            "简".repeat(300),
            "标".repeat(60)
        );
        let c = parse_generated_character(&raw).unwrap();
        assert_eq!(c.name.chars().count(), 40);
        assert_eq!(c.tagline.chars().count(), 120);
        assert_eq!(c.tags[0].chars().count(), 20);
        assert_eq!(c.description, "");

        assert!(parse_generated_character("{\"tagline\":\"有简介但没有名字\"}").is_err());
        assert!(parse_generated_character("完全不是 JSON").is_err());
        assert!(parse_generated_character("{not valid json}").is_err());
    }
}
