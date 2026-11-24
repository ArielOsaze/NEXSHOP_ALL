//! The Rust port of `utils/promoDiscountSplit.js`.

#![forbid(unsafe_code)]

use serde_json::{Value, json};

fn angka(v: &Value) -> f64 {
    match v {
        Value::Number(n) => n.as_f64().unwrap_or(0.0),
        Value::String(s) => s.trim().parse::<f64>().unwrap_or(0.0),
        Value::Bool(true) => 1.0,
        Value::Bool(false) => 0.0,
        _ => 0.0,
    }
}

fn bulat(x: f64) -> f64 {
    crate::js::math_round(x)
}

/// Port of `buildDiscountedIpaymuItems`.
pub fn build_discounted_ipaymu_items(
    items: Value,
    discount_amount: Value,
) -> Result<Value, String> {
    let daftar = items.as_array().cloned().unwrap_or_default();

    let baris: Vec<f64> = daftar
        .iter()
        .map(|it| {
            bulat(angka(it.get("price").unwrap_or(&Value::Null)))
                * angka(it.get("quantity").unwrap_or(&Value::Null))
        })
        .collect();
    let subtotal: f64 = baris.iter().sum();
    let diskon = bulat(angka(&discount_amount)).max(0.0).min(subtotal);

    let mut sisa = diskon;
    let jumlah = daftar.len();
    let mut hasil = Vec::with_capacity(jumlah);

    for (idx, it) in daftar.iter().enumerate() {
        let total_baris = baris[idx];
        let terakhir = idx + 1 == jumlah;
        let mut potong = if terakhir {
            sisa
        } else {
            bulat(diskon * (total_baris / if subtotal == 0.0 { 1.0 } else { subtotal }))
        };
        potong = potong.min(total_baris).min(sisa);
        sisa -= potong;

        let qty = angka(it.get("quantity").unwrap_or(&Value::Null));
        let nama = it
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let label = if qty > 1.0 {
            format!("{} ×{}", nama, crate::js::number_to_string(qty))
        } else {
            nama
        };
        // slice(0, 80) di JS memotong per code unit UTF-16.
        let label = crate::utf16::slice(&crate::utf16::units(&label), 0, 80);

        let id = match it.get("id") {
            Some(Value::String(s)) => s.clone(),
            Some(Value::Number(n)) => crate::js::number_to_string(n.as_f64().unwrap_or(0.0)),
            Some(Value::Bool(b)) => b.to_string(),
            Some(Value::Null) | None => "null".to_string(),
            _ => String::new(),
        };

        hasil.push(json!({
            "id": id,
            "name": label,
            "price": crate::js::number((total_baris - potong).max(0.0)),
            "quantity": 1
        }));
    }

    Ok(Value::Array(hasil))
}
