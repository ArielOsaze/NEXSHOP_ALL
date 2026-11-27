//! Port Rust dari `utils/emailValidation.js`.
//! Perilaku harus identik dengan versi JS, termasuk trim, batas 254,
//! dan regex yang titiknya tidak di-escape (sama seperti sumber JS).

#![forbid(unsafe_code)]

use serde_json::{Value, json};

/// Karakter yang dianggap whitespace oleh `String.prototype.trim` di JS.
fn is_js_space(c: char) -> bool {
    matches!(
        c,
        '\u{0009}'
            | '\u{000A}'
            | '\u{000B}'
            | '\u{000C}'
            | '\u{000D}'
            | '\u{0020}'
            | '\u{00A0}'
            | '\u{1680}'
            | '\u{2000}'
            ..='\u{200A}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202F}'
                | '\u{205F}'
                | '\u{3000}'
                | '\u{FEFF}'
    )
}

fn js_trim(s: &str) -> &str {
    s.trim_matches(is_js_space)
}

fn normalize(raw: &Value) -> String {
    let value = match raw {
        Value::String(s) => js_trim(s),
        _ => "",
    };
    let Some(at) = value.rfind('@') else {
        return value.to_string();
    };
    if at == 0 || at + 1 == value.len() {
        return value.to_string();
    }
    let local = &value[..at];
    let domain = value[at + 1..].to_lowercase();
    format!("{local}@{domain}")
}

/// Port of `normalizeEmail`.
pub fn normalize_email(raw_email: Value) -> Result<Value, String> {
    Ok(Value::String(normalize(&raw_email)))
}

/// Setara /^[^\s@]+@[^\s@]+\.[^\s@]+$/ tanpa crate regex.
fn format_valid(value: &str) -> bool {
    let Some((local, domain)) = value.split_once('@') else {
        return false;
    };
    if local.is_empty() || domain.is_empty() {
        return false;
    }
    if domain.contains('@') {
        return false;
    }
    if local.chars().any(is_js_space) || domain.chars().any(is_js_space) {
        return false;
    }
    let Some((before, after)) = domain.rsplit_once('.') else {
        return false;
    };
    !before.is_empty() && !after.is_empty()
}

/// Port of `validateEmail`.
pub fn validate_email(raw_email: Value) -> Result<Value, String> {
    let value = normalize(&raw_email);
    if value.is_empty() {
        return Ok(json!({
            "valid": false,
            "value": value,
            "message": "Email wajib diisi."
        }));
    }
    if value.encode_utf16().count() > 254 {
        return Ok(json!({
            "valid": false,
            "value": value,
            "message": "Email terlalu panjang."
        }));
    }
    if !format_valid(&value) {
        return Ok(json!({
            "valid": false,
            "value": value,
            "message": "Format email belum valid. Contoh: user@gmail.com."
        }));
    }
    Ok(json!({
        "valid": true,
        "value": value,
        "message": ""
    }))
}
