//! The Rust port of `utils/phoneNumber.js`.

#![forbid(unsafe_code)]

use serde_json::Value;

fn teks(v: &Value) -> Option<String> {
    match v {
        Value::String(s) => Some(s.clone()),
        _ => None,
    }
}

fn hanya_angka(s: &str) -> bool {
    !s.is_empty() && s.chars().all(|c| c.is_ascii_digit())
}

fn panjang_7_12(s: &str) -> bool {
    let n = s.chars().count();
    (7..=12).contains(&n) && hanya_angka(s)
}

/// Port of `normalizePhoneNumber`.
pub fn normalize_phone_number(phone: Value) -> Result<Value, String> {
    let asli = match teks(&phone) {
        Some(s) => s,
        None => return Ok(Value::String(String::new())),
    };
    let trimmed = asli.trim();
    if trimmed.is_empty() {
        return Ok(Value::String(String::new()));
    }
    // Hanya digit dan pemisah umum yang diterima.
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_digit() || matches!(c, '+' | ' ' | '(' | ')' | '.' | '-'))
    {
        return Ok(Value::String(String::new()));
    }
    let jumlah_plus = trimmed.chars().filter(|c| *c == '+').count();
    if jumlah_plus > 1 || (trimmed.contains('+') && !trimmed.starts_with('+')) {
        return Ok(Value::String(String::new()));
    }

    let compact: String = trimmed
        .chars()
        .filter(|c| !matches!(c, ' ' | '(' | ')' | '.' | '-'))
        .collect();

    let national = if let Some(sisa) = compact.strip_prefix("08") {
        if panjang_7_12(sisa) {
            format!("8{}", sisa)
        } else {
            return Ok(Value::String(String::new()));
        }
    } else if let Some(sisa) = compact.strip_prefix("628") {
        if panjang_7_12(sisa) {
            format!("8{}", sisa)
        } else {
            return Ok(Value::String(String::new()));
        }
    } else if let Some(sisa) = compact.strip_prefix("+628") {
        if panjang_7_12(sisa) {
            format!("8{}", sisa)
        } else {
            return Ok(Value::String(String::new()));
        }
    } else if let Some(sisa) = compact.strip_prefix('8') {
        if panjang_7_12(sisa) {
            compact.clone()
        } else {
            return Ok(Value::String(String::new()));
        }
    } else {
        return Ok(Value::String(String::new()));
    };

    Ok(Value::String(format!("+62{}", national)))
}

/// Port of `toFonntePhone`.
pub fn to_fonnte_phone(phone: Value) -> Result<Value, String> {
    let n = normalize_phone_number(phone)?;
    let s = n.as_str().unwrap_or("");
    if s.is_empty() {
        return Ok(Value::String(String::new()));
    }
    Ok(Value::String(s.trim_start_matches('+').to_string()))
}

/// Port of `toIpaymuPhone`.
pub fn to_ipaymu_phone(phone: Value) -> Result<Value, String> {
    let n = normalize_phone_number(phone)?;
    let s = n.as_str().unwrap_or("");
    if s.is_empty() {
        return Ok(Value::String(String::new()));
    }
    // +62 8xx -> 08xx
    Ok(Value::String(format!("0{}", &s[3..])))
}
