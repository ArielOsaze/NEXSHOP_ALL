//! The Rust port of `utils/qrisDinamis.js`.

#![forbid(unsafe_code)]

use serde_json::{Value, json};

fn ke_teks(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => crate::js::number_to_string(n.as_f64().unwrap_or(0.0)),
        _ => String::new(),
    }
}

fn angka(v: &Value) -> f64 {
    match v {
        Value::Number(n) => n.as_f64().unwrap_or(f64::NAN),
        Value::String(s) => {
            let t = s.trim();
            if t.is_empty() {
                0.0
            } else {
                t.parse::<f64>().unwrap_or(f64::NAN)
            }
        }
        Value::Bool(b) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        Value::Null => 0.0,
        _ => f64::NAN,
    }
}

/// CRC16-CCITT (0x1021, initial 0xFFFF), dihitung per code unit UTF-16
/// supaya sama persis dengan `charCodeAt` di JavaScript.
pub fn crc16(str_: Value) -> Result<Value, String> {
    let teks = match &str_ {
        Value::String(s) => s.clone(),
        // `str.length` pada number/boolean undefined: loop tidak jalan, hasil FFFF.
        Value::Number(_) | Value::Bool(_) => return Ok(Value::String("FFFF".into())),
        Value::Null => return Err("Cannot read properties of null (reading 'length')".into()),
        // Array punya length; loop jalan lalu charCodeAt gagal. Array kosong lolos.
        Value::Array(a) if a.is_empty() => return Ok(Value::String("FFFF".into())),
        Value::Array(_) => return Err("str.charCodeAt is not a function".into()),
        // Object tidak punya length: loop tidak jalan.
        _ => return Ok(Value::String("FFFF".into())),
    };
    let mut crc: u32 = 0xffff;
    for unit in teks.encode_utf16() {
        crc ^= (unit as u32) << 8;
        for _ in 0..8 {
            crc = if crc & 0x8000 != 0 {
                ((crc << 1) ^ 0x1021) & 0xffff
            } else {
                (crc << 1) & 0xffff
            };
        }
    }
    Ok(Value::String(format!("{:04X}", crc)))
}

fn unit_ke_teks(units: &[u16]) -> String {
    String::from_utf16_lossy(units)
}

fn parse_tlv(payload: &str) -> Vec<(String, String)> {
    let units: Vec<u16> = payload.encode_utf16().collect();
    let mut out = Vec::new();
    let mut i = 0usize;
    while i + 4 <= units.len() {
        let id = unit_ke_teks(&units[i..i + 2]);
        let panjang_teks = unit_ke_teks(&units[i + 2..i + 4]);
        let panjang = match panjang_teks.parse::<f64>() {
            Ok(n) if n.is_finite() => n as usize,
            _ => break,
        };
        if id.len() != 2 || !id.chars().all(|c| c.is_ascii_digit()) {
            break;
        }
        if i + 4 + panjang > units.len() {
            break;
        }
        let nilai = unit_ke_teks(&units[i + 4..i + 4 + panjang]);
        out.push((id, nilai));
        i += 4 + panjang;
    }
    out
}

fn build_tlv(tags: &[(String, String)]) -> String {
    let mut hasil = String::new();
    for (id, nilai) in tags {
        hasil.push_str(id);
        hasil.push_str(&format!("{:02}", nilai.encode_utf16().count()));
        hasil.push_str(nilai);
    }
    hasil
}

fn normalisasi_nominal(nominal: &Value) -> Result<String, String> {
    let n = crate::js::math_round(angka(nominal));
    if !n.is_finite() || n <= 0.0 {
        return Err("Nominal tidak valid".into());
    }
    Ok(format!("{}", n as i64))
}

/// Validasi payload QRIS: struktur TLV lengkap dan CRC cocok.
pub fn validasi_qris(payload: Value) -> Result<Value, String> {
    let bersih = ke_teks(&payload).trim().to_string();
    if !bersih.starts_with("000201") {
        return Ok(json!({"valid": false, "alasan": "Bukan payload QRIS"}));
    }
    let idx = match bersih.rfind("6304") {
        Some(i) => i as i64,
        None => -1,
    };
    if idx < 0 || bersih.len() as i64 != idx + 8 {
        return Ok(json!({"valid": false, "alasan": "Tag CRC tidak lengkap"}));
    }
    let idx = idx as usize;
    let isi = &bersih[..idx + 4];
    let crc_tertulis = bersih[idx + 4..].to_uppercase();
    let crc_hitung = match crc16(Value::String(isi.to_string()))? {
        Value::String(s) => s,
        _ => return Err("CRC tidak dapat dihitung".into()),
    };
    if crc_tertulis != crc_hitung {
        return Ok(json!({"valid": false, "alasan": "CRC tidak cocok"}));
    }
    let tags = parse_tlv(&bersih[..idx]);
    let nama = tags
        .iter()
        .find(|(id, _)| id == "59")
        .map(|(_, v)| v.clone());
    Ok(json!({
        "valid": true,
        "merchant": nama,
        "statis": !tags.iter().any(|(id, _)| id == "54")
    }))
}

/// Ubah QRIS statis menjadi QRIS dinamis dengan nominal tertentu.
pub fn bikin_qris_dinamis(payload_statis: Value, nominal: Value) -> Result<Value, String> {
    let cek = validasi_qris(payload_statis.clone())?;
    if cek.get("valid").and_then(|v| v.as_bool()) != Some(true) {
        let alasan = cek
            .get("alasan")
            .and_then(|v| v.as_str())
            .unwrap_or("tidak diketahui")
            .to_string();
        return Err(format!("QRIS statis tidak valid: {}", alasan));
    }

    let bersih = ke_teks(&payload_statis).trim().to_string();
    let idx = bersih.rfind("6304").unwrap_or(bersih.len());
    let tags: Vec<(String, String)> = parse_tlv(&bersih[..idx])
        .into_iter()
        .filter(|(id, _)| id != "54" && id != "63")
        .collect();

    let nilai_nominal = normalisasi_nominal(&nominal)?;
    let mut hasil: Vec<(String, String)> = Vec::with_capacity(tags.len() + 1);
    let mut disisipkan = false;
    for (id, nilai) in tags {
        if !disisipkan {
            let urutan = id.parse::<u32>().unwrap_or(0);
            if urutan > 54 {
                hasil.push(("54".to_string(), nilai_nominal.clone()));
                disisipkan = true;
            }
        }
        hasil.push((id, nilai));
    }
    if !disisipkan {
        hasil.push(("54".to_string(), nilai_nominal));
    }

    let tanpa_crc = build_tlv(&hasil) + "6304";
    let crc = match crc16(Value::String(tanpa_crc.clone()))? {
        Value::String(s) => s,
        _ => return Err("CRC tidak dapat dihitung".into()),
    };
    Ok(Value::String(tanpa_crc + &crc))
}

/// Ambil nominal dari QRIS dinamis (untuk verifikasi hasil).
pub fn baca_nominal(payload: Value) -> Result<Value, String> {
    let bersih = ke_teks(&payload).trim().to_string();
    let idx = match bersih.rfind("6304") {
        Some(i) => i,
        None => return Ok(Value::Null),
    };
    let tag = parse_tlv(&bersih[..idx])
        .into_iter()
        .find(|(id, _)| id == "54");
    match tag {
        Some((_, nilai)) => Ok(crate::js::number(nilai.parse::<f64>().unwrap_or(f64::NAN))),
        None => Ok(Value::Null),
    }
}
