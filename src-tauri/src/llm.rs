use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use futures_util::StreamExt;
use serde_json::{json, Value};
use tauri::ipc::Channel;

use crate::models::{ChatMessage, StreamEvent};

/// Build the chat completions endpoint from a user-supplied base URL.
/// Accepts both `https://host` and `https://host/v1` style base URLs.
pub fn endpoint(base_url: &str) -> String {
    let base = base_url.trim().trim_end_matches('/');
    if base.ends_with("/chat/completions") {
        base.to_string()
    } else {
        format!("{base}/chat/completions")
    }
}

/// Build the models listing endpoint from the same base URL.
pub fn models_endpoint(base_url: &str) -> String {
    let base = base_url.trim().trim_end_matches('/');
    if let Some(prefix) = base.strip_suffix("/chat/completions") {
        format!("{prefix}/models")
    } else {
        format!("{base}/models")
    }
}

/// Fetch the list of model ids exposed by an OpenAI-compatible `/models`.
pub async fn fetch_models(
    http: &reqwest::Client,
    base_url: &str,
    api_key: &str,
) -> Result<Vec<String>, String> {
    let resp = http
        .get(models_endpoint(base_url))
        .header("Authorization", format!("Bearer {}", api_key.trim()))
        .header("Accept", "application/json")
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| format!("连接失败：{e}"))?;
    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!(
            "接口返回 {}：{}",
            status.as_u16(),
            truncate(body.trim(), 200)
        ));
    }
    let v: Value = resp
        .json()
        .await
        .map_err(|e| format!("解析模型列表失败：{e}"))?;
    let mut ids: Vec<String> = Vec::new();
    if let Some(arr) = v.get("data").and_then(|x| x.as_array()) {
        for it in arr {
            if let Some(id) = it.get("id").and_then(|x| x.as_str()) {
                if !id.is_empty() {
                    ids.push(id.to_string());
                }
            } else if let Some(s) = it.as_str() {
                ids.push(s.to_string());
            }
        }
    } else if let Some(arr) = v.as_array() {
        for it in arr {
            if let Some(s) = it.as_str() {
                ids.push(s.to_string());
            } else if let Some(id) = it.get("id").and_then(|x| x.as_str()) {
                ids.push(id.to_string());
            }
        }
    }
    ids.sort_by_key(|s| s.to_lowercase());
    ids.dedup();
    if ids.is_empty() {
        return Err("接口没有返回任何模型".into());
    }
    Ok(ids)
}

fn truncate(s: &str, n: usize) -> String {
    let count = s.chars().count();
    let mut out: String = s.chars().take(n).collect();
    if count > n {
        out.push('…');
    }
    out
}

/// Add reasoning controls to an OpenAI-compatible request body.
/// Different providers name this differently (Zhipu `thinking.type`, Qwen
/// `enable_thinking`, OpenAI/OpenRouter `reasoning_effort`), so we send the
/// common variants together; `post_with_thinking` retries without them when
/// the provider rejects unknown parameters.
pub fn apply_thinking(payload: &mut Value, thinking: &str) -> bool {
    let mode = thinking.trim().to_ascii_lowercase();
    if mode.is_empty() || mode == "auto" {
        return false;
    }
    let Some(obj) = payload.as_object_mut() else {
        return false;
    };
    match mode.as_str() {
        "off" => {
            obj.insert("thinking".into(), json!({ "type": "disabled" }));
            obj.insert("enable_thinking".into(), json!(false));
            obj.insert("reasoning_effort".into(), json!("none"));
            true
        }
        "low" | "medium" | "high" => {
            obj.insert("thinking".into(), json!({ "type": "enabled" }));
            obj.insert("enable_thinking".into(), json!(true));
            obj.insert("reasoning_effort".into(), json!(mode));
            true
        }
        _ => false,
    }
}

fn should_retry_plain(status: u16, body: &str) -> bool {
    if status != 400 && status != 422 {
        return false;
    }
    let b = body.to_ascii_lowercase();
    if b.contains("thinking") || b.contains("reasoning") || b.contains("enable_thinking") {
        return true;
    }
    let unknown = b.contains("unknown")
        || b.contains("unrecognized")
        || b.contains("unexpected")
        || b.contains("unsupported")
        || b.contains("not supported")
        || b.contains("extra")
        || b.contains("未知")
        || b.contains("不支持");
    unknown
        && (b.contains("param")
            || b.contains("argument")
            || b.contains("field")
            || b.contains("参数"))
}

/// POST a chat completion body with the requested reasoning mode, falling back
/// once to the plain body when the provider rejects the reasoning fields.
async fn post_with_thinking(
    http: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    accept: &str,
    base_payload: &Value,
    thinking: &str,
    timeout: Option<std::time::Duration>,
) -> Result<reqwest::Response, (Option<u16>, String)> {
    let mut payload = base_payload.clone();
    let enhanced = apply_thinking(&mut payload, thinking);
    let send = |body: &Value| {
        let mut req = http
            .post(endpoint(base_url))
            .header("Authorization", format!("Bearer {}", api_key.trim()))
            .header("Accept", accept)
            .json(body);
        if let Some(t) = timeout {
            req = req.timeout(t);
        }
        req.send()
    };
    let resp = send(&payload)
        .await
        .map_err(|e| (None, format!("连接失败：{e}")))?;
    if resp.status().is_success() {
        return Ok(resp);
    }
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    if enhanced && should_retry_plain(status.as_u16(), &body) {
        let retry = send(base_payload)
            .await
            .map_err(|e| (None, format!("连接失败：{e}")))?;
        if retry.status().is_success() {
            return Ok(retry);
        }
        let st = retry.status();
        let b = retry.text().await.unwrap_or_default();
        return Err((Some(st.as_u16()), b));
    }
    Err((Some(status.as_u16()), body))
}

fn http_error_message(status: u16, body: &str, max_chars: usize) -> String {
    let parsed = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|v| {
            v.pointer("/error/message")
                .and_then(|x| x.as_str())
                .or_else(|| v.get("message").and_then(|x| x.as_str()))
                .map(|s| s.to_string())
        })
        .filter(|s| !s.trim().is_empty());
    let msg = parsed.unwrap_or_else(|| truncate(body.trim(), max_chars));
    format!("接口返回 {}：{}", status, truncate(msg.trim(), max_chars))
}

/// Send a minimal non-streaming chat completion to check that the endpoint,
/// API key and model id work together (used by the「测试」button in model config).
pub async fn test_model(
    http: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    model: &str,
    thinking: &str,
) -> Result<(), String> {
    let payload = json!({
        "model": model,
        "messages": [{ "role": "user", "content": "ping" }],
        "max_tokens": 16,
        "temperature": 0,
        "stream": false
    });
    let resp = match post_with_thinking(
        http,
        base_url,
        api_key,
        "application/json",
        &payload,
        thinking,
        Some(std::time::Duration::from_secs(30)),
    )
    .await
    {
        Ok(r) => r,
        Err((None, msg)) => return Err(msg),
        Err((Some(status), body)) => return Err(http_error_message(status, &body, 200)),
    };
    let text = resp.text().await.unwrap_or_default();
    let v: Value =
        serde_json::from_str(&text).map_err(|e| format!("响应解析失败：{e}"))?;
    if let Some(err) = v.get("error").filter(|e| !e.is_null()) {
        let msg = err
            .get("message")
            .and_then(|x| x.as_str())
            .unwrap_or("接口返回错误");
        return Err(msg.to_string());
    }
    let choices_ok = v
        .get("choices")
        .and_then(|c| c.as_array())
        .map(|a| !a.is_empty())
        .unwrap_or(false);
    if !choices_ok {
        return Err("接口可访问，但响应里没有 choices（可能不是 OpenAI 兼容接口）".into());
    }
    Ok(())
}

#[derive(Debug, Clone, PartialEq)]
pub enum StreamOutcome {
    Done(String),
    Cancelled,
    Error(String),
}

/// Build an OpenAI-compatible streaming request body for any message list.
pub fn build_payload(
    model: &str,
    messages: &[ChatMessage],
    temperature: Option<f64>,
    max_tokens: u32,
) -> Value {
    let msgs: Vec<Value> = messages
        .iter()
        .map(|m| json!({ "role": m.role, "content": m.content }))
        .collect();
    let mut payload = json!({
        "model": model,
        "messages": msgs,
        "stream": true,
        "max_tokens": max_tokens
    });
    if let Some(t) = temperature {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("temperature".to_string(), json!(t));
        }
    }
    payload
}

/// Stream a chat completion from an OpenAI-compatible endpoint and forward
/// SSE deltas over the Tauri channel. All failures are reported through an
/// `Error` event so the frontend has a single handling path.
#[allow(clippy::too_many_arguments)]
pub async fn stream_chat(
    http: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    model: &str,
    system: &str,
    user: &str,
    temperature: Option<f64>,
    max_tokens: u32,
    thinking: &str,
    cancel: Arc<AtomicBool>,
    channel: &Channel<StreamEvent>,
) -> StreamOutcome {
    let messages = vec![
        ChatMessage {
            role: "system".into(),
            content: system.to_string(),
        },
        ChatMessage {
            role: "user".into(),
            content: user.to_string(),
        },
    ];
    stream_chat_messages(
        http,
        base_url,
        api_key,
        model,
        &messages,
        temperature,
        max_tokens,
        thinking,
        cancel,
        channel,
    )
    .await
}

/// Multi-turn variant used by role-play: sends the full message list as-is.
#[allow(clippy::too_many_arguments)]
pub async fn stream_chat_messages(
    http: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    model: &str,
    messages: &[ChatMessage],
    temperature: Option<f64>,
    max_tokens: u32,
    thinking: &str,
    cancel: Arc<AtomicBool>,
    channel: &Channel<StreamEvent>,
) -> StreamOutcome {
    let emit = |e: StreamEvent| {
        let _ = channel.send(e);
    };

    if cancel.load(Ordering::Relaxed) {
        emit(StreamEvent::Cancelled);
        return StreamOutcome::Cancelled;
    }

    let payload = build_payload(model, messages, temperature, max_tokens);

    let resp = match post_with_thinking(
        http,
        base_url,
        api_key,
        "text/event-stream",
        &payload,
        thinking,
        None,
    )
    .await
    {
        Ok(r) => r,
        Err((None, msg)) => {
            emit(StreamEvent::Error {
                message: msg.clone(),
            });
            return StreamOutcome::Error(msg);
        }
        Err((Some(status), body)) => {
            let message = http_error_message(status, &body, 300);
            emit(StreamEvent::Error {
                message: message.clone(),
            });
            return StreamOutcome::Error(message);
        }
    };

    let mut stream = resp.bytes_stream();
    let mut buf: Vec<u8> = Vec::new();
    let mut full = String::new();
    let mut reasoning_announced = false;
    let mut finished = false;

    while let Some(item) = stream.next().await {
        if cancel.load(Ordering::Relaxed) {
            emit(StreamEvent::Cancelled);
            return StreamOutcome::Cancelled;
        }
        let chunk = match item {
            Ok(c) => c,
            Err(e) => {
                let message = format!("读取流失败：{e}");
                emit(StreamEvent::Error {
                    message: message.clone(),
                });
                return StreamOutcome::Error(message);
            }
        };
        buf.extend_from_slice(&chunk);

        while let Some(pos) = buf.iter().position(|&b| b == b'\n') {
            let line_bytes: Vec<u8> = buf.drain(..=pos).collect();
            let trimmed = &line_bytes[..line_bytes.len().saturating_sub(1)];
            let line = String::from_utf8_lossy(trimmed).trim().to_string();
            if line.is_empty() || line.starts_with(':') {
                continue;
            }
            let Some(data) = line.strip_prefix("data:") else {
                continue;
            };
            let data = data.trim();
            if data == "[DONE]" {
                finished = true;
                break;
            }
            let Ok(v) = serde_json::from_str::<Value>(data) else {
                continue;
            };
            if let Some(err) = v.get("error") {
                let message = err
                    .get("message")
                    .and_then(|m| m.as_str())
                    .unwrap_or("接口返回错误")
                    .to_string();
                emit(StreamEvent::Error {
                    message: message.clone(),
                });
                return StreamOutcome::Error(message);
            }
            let Some(delta) = v.pointer("/choices/0/delta") else {
                continue;
            };
            if let Some(rc) = delta.get("reasoning_content").and_then(|x| x.as_str()) {
                if !rc.is_empty() && !reasoning_announced {
                    reasoning_announced = true;
                    emit(StreamEvent::Reasoning);
                }
            }
            if let Some(content) = delta.get("content").and_then(|x| x.as_str()) {
                if !content.is_empty() {
                    full.push_str(content);
                    emit(StreamEvent::Delta {
                        text: content.to_string(),
                    });
                }
            }
        }
        if finished {
            break;
        }
    }

    if cancel.load(Ordering::Relaxed) {
        emit(StreamEvent::Cancelled);
        return StreamOutcome::Cancelled;
    }
    emit(StreamEvent::Done { text: full.clone() });
    StreamOutcome::Done(full)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn endpoints_are_built_from_base() {
        assert_eq!(endpoint("http://host"), "http://host/chat/completions");
        assert_eq!(endpoint("http://host/v1/"), "http://host/v1/chat/completions");
        assert_eq!(
            endpoint("http://host/v1/chat/completions"),
            "http://host/v1/chat/completions"
        );
        assert_eq!(models_endpoint("http://host"), "http://host/models");
        assert_eq!(models_endpoint("http://host/v1"), "http://host/v1/models");
        assert_eq!(
            models_endpoint("http://host/v1/chat/completions"),
            "http://host/v1/models"
        );
    }

    #[test]
    fn thinking_flags_shape_payload_and_retry_detection() {
        let mut p = json!({ "model": "m" });
        assert!(!apply_thinking(&mut p, ""));
        assert!(p.get("thinking").is_none());
        assert!(apply_thinking(&mut p, "off"));
        assert_eq!(p["thinking"]["type"], "disabled");
        assert_eq!(p["enable_thinking"], false);
        assert_eq!(p["reasoning_effort"], "none");

        let mut q = json!({ "model": "m" });
        assert!(apply_thinking(&mut q, "low"));
        assert_eq!(q["thinking"]["type"], "enabled");
        assert_eq!(q["enable_thinking"], true);
        assert_eq!(q["reasoning_effort"], "low");

        assert!(should_retry_plain(400, "Unrecognized request argument supplied: thinking"));
        assert!(should_retry_plain(400, "Unknown parameter: reasoning_effort"));
        assert!(!should_retry_plain(400, "max_tokens is too large"));
        assert!(!should_retry_plain(401, "thinking error"));
    }
}
