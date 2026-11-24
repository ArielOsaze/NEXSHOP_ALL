//! JS bindings for `utils/resellerPricing.js`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use wasm_bindgen::prelude::*;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;
pub mod utf16;

/// `lantaiHargaReseller`.
fn lantai_harga_reseller_inner(harga_beli: String) -> Result<String, String> {
    let harga_beli = crate::js::from_json(&harga_beli)?;
    let out = port::lantai_harga_reseller(harga_beli)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "lantaiHargaReseller")]
pub fn lantai_harga_reseller(harga_beli: String) -> Result<String, JsError> {
    lantai_harga_reseller_inner(harga_beli).map_err(|e| JsError::new(&e))
}

/// `hitungHargaReseller`.
fn hitung_harga_reseller_inner(
    harga_jual: String,
    harga_beli: String,
    persen: String,
) -> Result<String, String> {
    let harga_jual = crate::js::from_json(&harga_jual)?;
    let harga_beli = crate::js::from_json(&harga_beli)?;
    let persen = crate::js::from_json(&persen)?;
    let out = port::hitung_harga_reseller(harga_jual, harga_beli, persen)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "hitungHargaReseller")]
pub fn hitung_harga_reseller(
    harga_jual: String,
    harga_beli: String,
    persen: String,
) -> Result<String, JsError> {
    hitung_harga_reseller_inner(harga_jual, harga_beli, persen).map_err(|e| JsError::new(&e))
}

/// `bulatkanRupiah`.
fn bulatkan_rupiah_inner(nilai: String) -> Result<String, String> {
    let nilai = crate::js::from_json(&nilai)?;
    let out = port::bulatkan_rupiah(nilai)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "bulatkanRupiah")]
pub fn bulatkan_rupiah(nilai: String) -> Result<String, JsError> {
    bulatkan_rupiah_inner(nilai).map_err(|e| JsError::new(&e))
}

// ---- the binary wire ------------------------------------------------------------------------

thread_local! {
    static WIRE_IN: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
    static WIRE_OUT: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// This module's memory, where `index.cjs` reads and writes the wire buffers.
#[wasm_bindgen(js_name = "rustAnythingWireMemory")]
pub fn rust_anything_wire_memory() -> JsValue {
    wasm_bindgen::memory()
}

/// The address of an argument buffer of `len` bytes.
#[wasm_bindgen(js_name = "rustAnythingWireIn")]
pub fn rust_anything_wire_in(len: u32) -> u32 {
    WIRE_IN.with(|b| {
        let mut b = b.borrow_mut();
        b.resize(len as usize, 0);
        b.as_mut_ptr() as usize as u32
    })
}

/// The address of the last result.
#[wasm_bindgen(js_name = "rustAnythingWireOut")]
pub fn rust_anything_wire_out() -> u32 {
    WIRE_OUT.with(|b| b.borrow().as_ptr() as usize as u32)
}

/// Reads `len` argument bytes, runs `f`, and keeps its result for `rustAnythingWireOut`.
fn wire_io(
    len: u32,
    f: impl FnOnce(&mut wire::Reader, &mut wire::Writer) -> Result<(), String>,
) -> Result<u32, JsError> {
    let input = WIRE_IN.with(|b| std::mem::take(&mut *b.borrow_mut()));
    let mut w = wire::Writer::default();
    let result = f(
        &mut wire::Reader::new(&input[..(len as usize).min(input.len())]),
        &mut w,
    );
    WIRE_IN.with(|b| *b.borrow_mut() = input);
    match result {
        // A result of another shape than the TS type: JS runs the call through JSON.
        Err(e) if e.starts_with(wire::MISMATCH) => return Ok(u32::MAX),
        other => other.map_err(|e| JsError::new(&e))?,
    }
    let n = w.0.len();
    WIRE_OUT.with(|b| *b.borrow_mut() = w.0);
    Ok(u32::try_from(n).unwrap_or(u32::MAX))
}

static S_LANTAI_HARGA_RESELLER_0: wire::Schema = wire::Schema::Dyn;
static S_LANTAI_HARGA_RESELLER_OUT: wire::Schema = wire::Schema::Dyn;

/// `lantaiHargaReseller` over the binary wire.
#[wasm_bindgen(js_name = "lantaiHargaResellerWire")]
pub fn lantai_harga_reseller_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let harga_beli: serde_json::Value = wire::read_value(r, &S_LANTAI_HARGA_RESELLER_0)?;
        let out = &port::lantai_harga_reseller(harga_beli)?;
        wire::write_value(w, out, &S_LANTAI_HARGA_RESELLER_OUT)?;
        Ok(())
    })
}

static S_HITUNG_HARGA_RESELLER_0: wire::Schema = wire::Schema::Dyn;
static S_HITUNG_HARGA_RESELLER_1: wire::Schema = wire::Schema::Dyn;
static S_HITUNG_HARGA_RESELLER_2: wire::Schema = wire::Schema::Dyn;
static S_HITUNG_HARGA_RESELLER_OUT: wire::Schema = wire::Schema::Dyn;

/// `hitungHargaReseller` over the binary wire.
#[wasm_bindgen(js_name = "hitungHargaResellerWire")]
pub fn hitung_harga_reseller_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let harga_jual: serde_json::Value = wire::read_value(r, &S_HITUNG_HARGA_RESELLER_0)?;
        let harga_beli: serde_json::Value = wire::read_value(r, &S_HITUNG_HARGA_RESELLER_1)?;
        let persen: serde_json::Value = wire::read_value(r, &S_HITUNG_HARGA_RESELLER_2)?;
        let out = &port::hitung_harga_reseller(harga_jual, harga_beli, persen)?;
        wire::write_value(w, out, &S_HITUNG_HARGA_RESELLER_OUT)?;
        Ok(())
    })
}

static S_BULATKAN_RUPIAH_0: wire::Schema = wire::Schema::Dyn;
static S_BULATKAN_RUPIAH_OUT: wire::Schema = wire::Schema::Dyn;

/// `bulatkanRupiah` over the binary wire.
#[wasm_bindgen(js_name = "bulatkanRupiahWire")]
pub fn bulatkan_rupiah_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let nilai: serde_json::Value = wire::read_value(r, &S_BULATKAN_RUPIAH_0)?;
        let out = &port::bulatkan_rupiah(nilai)?;
        wire::write_value(w, out, &S_BULATKAN_RUPIAH_OUT)?;
        Ok(())
    })
}
