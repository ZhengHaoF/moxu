use crate::models::*;

pub struct BuiltPrompt {
    pub system: String,
    pub user: String,
    pub items: Vec<ContextItem>,
}

pub fn split_paragraphs(content: &str) -> Vec<String> {
    content
        .split('\n')
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect()
}

fn brief(s: &str, max_chars: usize) -> String {
    let count = s.chars().count();
    let mut out: String = s.chars().take(max_chars).collect();
    if count > max_chars {
        out.push('…');
    }
    out
}

fn tag_class_for(key: &str) -> &'static str {
    match key {
        "char" => "char",
        "place" => "place",
        "item" => "item",
        "faction" => "faction",
        _ => "other",
    }
}

/// Assemble the prompt sent to the model. Also returns a compact list of the
/// context that was actually included, so the draft sheet can display it.
pub fn build(
    project: &Project,
    chapter: &Chapter,
    prev: Option<&ChapterMeta>,
    types: &[SettingType],
    items: &[SettingItem],
    app: &AppSettings,
    action: &str,
    para_index: Option<usize>,
    instruction: Option<&str>,
    custom_prompt: &str,
) -> BuiltPrompt {
    let mut ctx_items: Vec<ContextItem> = Vec::new();
    if app.auto_context {
        for t in types {
            let group: Vec<&SettingItem> = items.iter().filter(|i| i.type_key == t.key).collect();
            if group.is_empty() {
                continue;
            }
            let text = group
                .iter()
                .take(6)
                .map(|i| format!("{} · {}", i.name, brief(&i.description, 36)))
                .collect::<Vec<_>>()
                .join("；");
            ctx_items.push(ContextItem {
                tag: t.label.clone(),
                tag_class: tag_class_for(&t.key).to_string(),
                text,
            });
        }
    }
    if let Some(p) = prev {
        if !p.summary.trim().is_empty() {
            ctx_items.push(ContextItem {
                tag: "前情".into(),
                tag_class: "sum".into(),
                text: format!("第 {} 章摘要：{}", p.idx, p.summary.trim()),
            });
        }
    }

    let mut system = format!(
        "你是一位中文小说写作助手，正在协助作者创作长篇小说《{}》。",
        project.title
    );
    if !ctx_items.is_empty() {
        system.push_str("\n\n【世界观设定】\n");
        for it in &ctx_items {
            system.push_str(&format!("- {}：{}\n", it.tag, it.text));
        }
    }
    if !app.style_preset.trim().is_empty() {
        system.push_str(&format!("\n文风偏好：{}。\n", app.style_preset.trim()));
    }
    if !custom_prompt.trim().is_empty() {
        system.push_str("\n【作者自定义要求】\n");
        system.push_str(custom_prompt.trim());
        system.push('\n');
    }
    system.push_str(
        "\n写作规则：\n1. 只输出小说正文，不要解释、标题、序号或 Markdown 标记。\n2. 保持与原文一致的人称、时态与文风。",
    );

    let paras = split_paragraphs(&chapter.content);
    // Per-novel target for one generated chunk (UI slider: 100–1500, step 50).
    let gen_words = project
        .gen_words
        .clamp(crate::db::GEN_WORDS_MIN, crate::db::GEN_WORDS_MAX);
    let instr = instruction.unwrap_or("").trim();
    let instr_line = if instr.is_empty() {
        String::new()
    } else {
        format!("\n作者补充要求：{}", instr)
    };
    let outline = chapter.outline.trim();
    let outline_block = if outline.is_empty() {
        String::new()
    } else {
        format!("【本章梗概】\n{}\n\n", outline)
    };

    let user = match action {
        "续写" => {
            let body = match para_index {
                Some(i) if i < paras.len() => paras[..=i].join("\n\n"),
                _ => paras.join("\n\n"),
            };
            if body.is_empty() {
                let task = if outline.is_empty() {
                    format!(
                        "接着上文续写约 {} 字，只输出续写内容，不要重复原文。",
                        gen_words
                    )
                } else {
                    format!(
                        "本章还没有正文，请依据【本章梗概】写出本章开头约 {} 字，围绕梗概里的因果与转折展开场景，只输出正文，不要复述梗概或解释。",
                        gen_words
                    )
                };
                format!(
                    "{}【当前正文】\n（本章正文为空，请依据设定直接开始写本章开头）\n\n【任务】{}{}",
                    outline_block, task, instr_line
                )
            } else {
                format!(
                    "{}【当前正文】\n{}\n\n【任务】接着上文续写约 {} 字，只输出续写内容，不要重复原文。若已写正文与【本章梗概】有出入，以已写正文为准，顺着梗概尚未写完的部分继续推进。{}",
                    outline_block, body, gen_words, instr_line
                )
            }
        }
        "扩写" => {
            let target = target_paragraph(&paras, para_index);
            format!(
                "{}【需要扩写的段落】\n{}\n\n【任务】扩写这一段：展开细节、环境与心理描写，保持原有情节。只输出扩写后的段落，不要复述原段落。{}",
                outline_block, target, instr_line
            )
        }
        "润色" => {
            let target = target_paragraph(&paras, para_index);
            format!(
                "【需要润色的段落】\n{}\n\n【任务】润色这一段：只改表达，不改意思，贴合文风偏好。只输出修改后的段落，不要复述原段落。{}",
                target, instr_line
            )
        }
        "改写" => {
            let target = target_paragraph(&paras, para_index);
            format!(
                "【需要改写的段落】\n{}\n\n【任务】改写这一段：可调整视角、语气或长度，但保留核心情节。只输出改写后的段落，不要复述原段落。{}",
                target, instr_line
            )
        }
        "问一句" => {
            let q = if instr.is_empty() {
                "请分析当前章节的情节、人物动机与伏笔，并给出写作建议。"
            } else {
                instr
            };
            format!(
                "{}【当前章节正文】\n{}\n\n【作者的问题】\n{}\n\n请结合已给出的设定、章节梗概与正文回答，简洁具体，不要写入正文。",
                outline_block,
                paras.join("\n\n"),
                q
            )
        }
        _ => format!(
            "【当前正文】\n{}\n\n【任务】{} {}",
            paras.join("\n\n"),
            action,
            instr_line
        ),
    };

    BuiltPrompt {
        system,
        user,
        items: ctx_items,
    }
}

fn target_paragraph(paras: &[String], para_index: Option<usize>) -> String {
    match para_index {
        Some(i) if i < paras.len() => paras[i].clone(),
        _ => paras.last().cloned().unwrap_or_default(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app() -> AppSettings {
        AppSettings {
            llm_base_url: String::new(),
            llm_model: String::new(),
            llm_temperature: 0.8,
            llm_max_tokens: 2048,
            llm_thinking: String::new(),
            style_preset: "冷硬 · 短句".into(),
            auto_context: true,
            auto_summary: true,
            api_key_set: true,
            api_key_masked: String::new(),
        }
    }

    fn sample() -> (Project, Chapter, Vec<SettingType>, Vec<SettingItem>) {
        let project = Project {
            id: 1,
            title: "雪满弓刀".into(),
            author: String::new(),
            status: String::new(),
            style_preset: "冷硬 · 短句".into(),
            gen_words: crate::db::GEN_WORDS_DEFAULT,
        };
        let chapter = Chapter {
            id: 1,
            project_id: 1,
            idx: 1,
            title: "雪夜渡口".into(),
            summary: String::new(),
            outline: String::new(),
            status: "done".into(),
            content: "第一段。\n\n第二段。".into(),
            word_count: 8,
        };
        let types = vec![SettingType {
            key: "char".into(),
            label: "角色".into(),
        }];
        let items = vec![SettingItem {
            id: 1,
            type_key: "char".into(),
            name: "谢无咎".into(),
            ava: "谢".into(),
            description: "落魄剑客".into(),
            meta: vec![],
        }];
        (project, chapter, types, items)
    }

    #[test]
    fn polish_prompt_uses_target_paragraph_only() {
        let (project, chapter, types, items) = sample();
        let built = build(&project, &chapter, None, &types, &items, &app(), "润色", Some(1), None, "");
        assert!(built.system.contains("雪满弓刀"));
        assert!(built.system.contains("谢无咎"));
        assert!(built.system.contains("冷硬 · 短句"));
        assert!(built.user.contains("第二段。"));
        assert!(!built.user.contains("第一段"));
        assert_eq!(built.items.len(), 1);
    }

    #[test]
    fn continue_prompt_cuts_at_selected_paragraph_and_keeps_instruction() {
        let (project, chapter, types, items) = sample();
        let built = build(
            &project,
            &chapter,
            None,
            &types,
            &items,
            &app(),
            "续写",
            Some(0),
            Some("写紧张一点"),
            "",
        );
        assert!(built.user.contains("第一段"));
        assert!(!built.user.contains("第二段"));
        assert!(built.user.contains("写紧张一点"));
    }

    #[test]
    fn gen_words_setting_steers_continue_length_only() {
        let (mut project, mut chapter, types, items) = sample();
        project.gen_words = 750;

        // Continuation with existing prose.
        let cont = build(&project, &chapter, None, &types, &items, &app(), "续写", None, None, "");
        assert!(cont.user.contains("接着上文续写约 750 字"));

        // Empty chapter (no outline): still a fresh opening chunk.
        chapter.content.clear();
        let open_plain = build(&project, &chapter, None, &types, &items, &app(), "续写", None, None, "");
        assert!(open_plain.user.contains("接着上文续写约 750 字"));

        // Empty chapter with a synopsis: opening guided by the synopsis.
        chapter.outline = "谢无咎回到渡口，看见灯还亮着。".into();
        let open = build(&project, &chapter, None, &types, &items, &app(), "续写", None, None, "");
        assert!(open.user.contains("写出本章开头约 750 字"));

        // Polish / rewrite / expand / question are not length-steered.
        chapter.content = "第一段。\n\n第二段。".into();
        for action in ["润色", "改写", "扩写", "问一句"] {
            let b = build(&project, &chapter, None, &types, &items, &app(), action, Some(0), None, "");
            assert!(
                !b.user.contains("约 750 字"),
                "action {action} should not use gen_words"
            );
        }

        // Out-of-range legacy values are clamped to 100..=1500.
        project.gen_words = 9000;
        let clamped = build(&project, &chapter, None, &types, &items, &app(), "续写", None, None, "");
        assert!(clamped.user.contains("约 1500 字"));
    }

    #[test]
    fn custom_system_prompt_is_appended_before_writing_rules() {
        let (project, chapter, types, items) = sample();
        let built = build(
            &project,
            &chapter,
            None,
            &types,
            &items,
            &app(),
            "续写",
            None,
            None,
            "  你是一位古典武侠小说家，多用短句，少用比喻。  ",
        );
        assert!(built.system.contains("【作者自定义要求】"));
        assert!(built.system.contains("你是一位古典武侠小说家，多用短句，少用比喻。"));
        let custom_pos = built.system.find("【作者自定义要求】").unwrap();
        let rules_pos = built.system.find("写作规则：").unwrap();
        assert!(custom_pos < rules_pos);
        // Built-in format rules and context are still kept.
        assert!(built.system.contains("只输出小说正文"));
        assert!(built.system.contains("谢无咎"));

        // Blank prompt leaves the system message unchanged.
        let plain = build(&project, &chapter, None, &types, &items, &app(), "续写", None, None, "   ");
        assert!(!plain.system.contains("【作者自定义要求】"));
    }

    #[test]
    fn chapter_outline_guides_prose_actions_only() {
        let (project, mut chapter, types, items) = sample();
        chapter.outline = "谢无咎深夜回到渡口，发现渡口的灯还亮着，屋里似乎有人在等他。".into();
        chapter.content = String::new();

        // Empty chapter: the synopsis becomes the task guide for opening prose.
        let cont = build(&project, &chapter, None, &types, &items, &app(), "续写", None, None, "");
        assert!(cont.user.contains("【本章梗概】"));
        assert!(cont.user.contains("谢无咎深夜回到渡口"));
        assert!(cont.user.contains("写出本章开头"));
        assert!(cont.user.contains("约 400 字"));

        // Unified question also sees the synopsis.
        let ask = build(&project, &chapter, None, &types, &items, &app(), "问一句", None, None, "");
        assert!(ask.user.contains("【本章梗概】"));

        // Polish / rewrite only touch wording and must not be steered by the synopsis.
        chapter.content = "第一段。\n\n第二段。".into();
        let polish = build(&project, &chapter, None, &types, &items, &app(), "润色", Some(0), None, "");
        assert!(!polish.user.contains("【本章梗概】"));
        let rewrite = build(&project, &chapter, None, &types, &items, &app(), "改写", Some(0), None, "");
        assert!(!rewrite.user.contains("【本章梗概】"));
    }
}
