use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use futures_util::StreamExt;
use serde_json::{json, Value};
use tauri::ipc::Channel;

use crate::models::StreamEvent;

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
    cancel: Arc<AtomicBool>,
    channel: &Channel<StreamEvent>,
) {
    let emit = |e: StreamEvent| {
        let _ = channel.send(e);
    };

    if cancel.load(Ordering::Relaxed) {
        emit(StreamEvent::Cancelled);
        return;
    }

    let mut payload = json!({
        "model": model,
        "messages": [
            { "role": "system", "content": system },
            { "role": "user", "content": user }
        ],
        "stream": true,
        "max_tokens": max_tokens
    });
    if let Some(t) = temperature {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("temperature".to_string(), json!(t));
        }
    }

    let resp = http
        .post(endpoint(base_url))
        .header("Authorization", format!("Bearer {}", api_key.trim()))
        .header("Accept", "text/event-stream")
        .json(&payload)
        .send()
        .await;

    let resp = match resp {
        Ok(r) => r,
        Err(e) => {
            emit(StreamEvent::Error {
                message: format!("连接失败：{e}"),
            });
            return;
        }
    };

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        emit(StreamEvent::Error {
            message: format!("接口返回 {}：{}", status.as_u16(), truncate(body.trim(), 300)),
        });
        return;
    }

    let mut stream = resp.bytes_stream();
    let mut buf: Vec<u8> = Vec::new();
    let mut full = String::new();
    let mut reasoning_announced = false;
    let mut finished = false;

    while let Some(item) = stream.next().await {
        if cancel.load(Ordering::Relaxed) {
            emit(StreamEvent::Cancelled);
            return;
        }
        let chunk = match item {
            Ok(c) => c,
            Err(e) => {
                emit(StreamEvent::Error {
                    message: format!("读取流失败：{e}"),
                });
                return;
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
                let msg = err
                    .get("message")
                    .and_then(|m| m.as_str())
                    .unwrap_or("接口返回错误")
                    .to_string();
                emit(StreamEvent::Error { message: msg });
                return;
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
        return;
    }
    emit(StreamEvent::Done { text: full });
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
}
