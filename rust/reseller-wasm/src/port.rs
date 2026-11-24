//! The Rust port of `utils/resellerPricing.js`.

#![forbid(unsafe_code)]

use serde_json::{Value, json};

const MIN_MARGIN_PERSEN: f64 = 1.0;
const MIN_MARGIN_FLAT: f64 = 100.0;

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

fn atau_nol(v: &Value) -> f64 {
    let n = angka(v);
    if n.is_nan() { 0.0 } else { n }
}

fn bulat(x: f64) -> f64 {
    crate::js::math_round(x)
}

/// `Number(x.toFixed(2))` untuk nilai positif.
fn dua_desimal(x: f64) -> f64 {
    let skala = x * 100.0;
    let dibulatkan = if skala >= 0.0 {
        (skala + 0.5).floor()
    } else {
        (skala - 0.5).ceil()
    };
    dibulatkan / 100.0
}

/// Port of `lantaiHargaReseller`.
pub fn lantai_harga_reseller(harga_beli: Value) -> Result<Value, String> {
    let modal = atau_nol(&harga_beli);
    if modal <= 0.0 {
        return Ok(crate::js::number(0.0));
    }
    let margin_persen = (modal * (1.0 + MIN_MARGIN_PERSEN / 100.0)).ceil();
    let margin_flat = modal + MIN_MARGIN_FLAT;
    Ok(crate::js::number(margin_persen.max(margin_flat)))
}

/// Port of `hitungHargaReseller`.
pub fn hitung_harga_reseller(
    harga_jual: Value,
    harga_beli: Value,
    persen: Value,
) -> Result<Value, String> {
    let normal = bulat(atau_nol(&harga_jual));
    let modal = bulat(atau_nol(&harga_beli));
    let diskon_persen = atau_nol(&persen);

    if normal <= 0.0 || (modal > 0.0 && normal <= modal) {
        return Ok(json!({
            "harga": Value::Null,
            "harga_normal": crate::js::number(normal),
            "hemat": 0,
            "persen_efektif": 0,
            "kena_lantai": false,
            "sellable": false,
            "reason": "Harga jual tidak di atas modal supplier"
        }));
    }

    if diskon_persen <= 0.0 {
        return Ok(json!({
            "harga": crate::js::number(normal),
            "harga_normal": crate::js::number(normal),
            "hemat": 0,
            "persen_efektif": 0,
            "kena_lantai": false,
            "sellable": true
        }));
    }

    let lantai = lantai_harga_reseller(crate::js::number(modal))?
        .as_f64()
        .unwrap_or(0.0);
    let harga_diskon = bulat(normal * (1.0 - diskon_persen / 100.0));

    if harga_diskon < lantai && lantai > normal {
        return Ok(json!({
            "harga": Value::Null,
            "harga_normal": crate::js::number(normal),
            "hemat": 0,
            "persen_efektif": 0,
            "kena_lantai": true,
            "sellable": false,
            "reason": "Harga normal tidak cukup untuk memenuhi lantai margin NexShop"
        }));
    }

    let harga = if harga_diskon < lantai {
        lantai
    } else {
        harga_diskon
    };
    let hemat = (normal - harga).max(0.0);
    let persen_efektif = if normal > 0.0 {
        dua_desimal((hemat / normal) * 100.0)
    } else {
        0.0
    };
    Ok(json!({
        "harga": crate::js::number(harga),
        "harga_normal": crate::js::number(normal),
        "hemat": crate::js::number(hemat),
        "persen_efektif": crate::js::number(persen_efektif),
        "kena_lantai": harga_diskon < lantai,
        "sellable": true
    }))
}

/// Port of `bulatkanRupiah`.
pub fn bulatkan_rupiah(nilai: Value) -> Result<Value, String> {
    Ok(crate::js::number(bulat(atau_nol(&nilai))))
}
