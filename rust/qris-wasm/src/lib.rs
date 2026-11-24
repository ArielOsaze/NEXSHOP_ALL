//! JS bindings for `utils/qrisDinamis.js`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use wasm_bindgen::prelude::*;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;
pub mod utf16;

/// `bikinQrisDinamis`.
fn bikin_qris_dinamis_inner(payload_statis: String, nominal: String) -> Result<String, String> {
    let payload_statis = crate::js::from_json(&payload_statis)?;
    let nominal = crate::js::from_json(&nominal)?;
    let out = port::bikin_qris_dinamis(payload_statis, nominal)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "bikinQrisDinamis")]
pub fn bikin_qris_dinamis(payload_statis: String, nominal: String) -> Result<String, JsError> {
    bikin_qris_dinamis_inner(payload_statis, nominal).map_err(|e| JsError::new(&e))
}

/// `validasiQris`.
fn validasi_qris_inner(payload: String) -> Result<String, String> {
    let payload = crate::js::from_json(&payload)?;
    let out = port::validasi_qris(payload)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "validasiQris")]
pub fn validasi_qris(payload: String) -> Result<String, JsError> {
    validasi_qris_inner(payload).map_err(|e| JsError::new(&e))
}

/// `bacaNominal`.
fn baca_nominal_inner(payload: String) -> Result<String, String> {
    let payload = crate::js::from_json(&payload)?;
    let out = port::baca_nominal(payload)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "bacaNominal")]
pub fn baca_nominal(payload: String) -> Result<String, JsError> {
    baca_nominal_inner(payload).map_err(|e| JsError::new(&e))
}

/// `crc16`.
fn crc16_inner(str: String) -> Result<String, String> {
    let str = crate::js::from_json(&str)?;
    let out = port::crc16(str)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "crc16")]
pub fn crc16(str: String) -> Result<String, JsError> {
    crc16_inner(str).map_err(|e| JsError::new(&e))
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

static S_BIKIN_QRIS_DINAMIS_0: wire::Schema = wire::Schema::Dyn;
static S_BIKIN_QRIS_DINAMIS_1: wire::Schema = wire::Schema::Dyn;
static S_BIKIN_QRIS_DINAMIS_OUT: wire::Schema = wire::Schema::Dyn;

/// `bikinQrisDinamis` over the binary wire.
#[wasm_bindgen(js_name = "bikinQrisDinamisWire")]
pub fn bikin_qris_dinamis_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let payload_statis: serde_json::Value = wire::read_value(r, &S_BIKIN_QRIS_DINAMIS_0)?;
        let nominal: serde_json::Value = wire::read_value(r, &S_BIKIN_QRIS_DINAMIS_1)?;
        let out = &port::bikin_qris_dinamis(payload_statis, nominal)?;
        wire::write_value(w, out, &S_BIKIN_QRIS_DINAMIS_OUT)?;
        Ok(())
    })
}

static S_VALIDASI_QRIS_0: wire::Schema = wire::Schema::Dyn;
static S_VALIDASI_QRIS_OUT: wire::Schema = wire::Schema::Dyn;

/// `validasiQris` over the binary wire.
#[wasm_bindgen(js_name = "validasiQrisWire")]
pub fn validasi_qris_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let payload: serde_json::Value = wire::read_value(r, &S_VALIDASI_QRIS_0)?;
        let out = &port::validasi_qris(payload)?;
        wire::write_value(w, out, &S_VALIDASI_QRIS_OUT)?;
        Ok(())
    })
}

static S_BACA_NOMINAL_0: wire::Schema = wire::Schema::Dyn;
static S_BACA_NOMINAL_OUT: wire::Schema = wire::Schema::Dyn;

/// `bacaNominal` over the binary wire.
#[wasm_bindgen(js_name = "bacaNominalWire")]
pub fn baca_nominal_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let payload: serde_json::Value = wire::read_value(r, &S_BACA_NOMINAL_0)?;
        let out = &port::baca_nominal(payload)?;
        wire::write_value(w, out, &S_BACA_NOMINAL_OUT)?;
        Ok(())
    })
}

static S_CRC16_0: wire::Schema = wire::Schema::Dyn;
static S_CRC16_OUT: wire::Schema = wire::Schema::Dyn;

/// `crc16` over the binary wire.
#[wasm_bindgen(js_name = "crc16Wire")]
pub fn crc16_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let str: serde_json::Value = wire::read_value(r, &S_CRC16_0)?;
        let out = &port::crc16(str)?;
        wire::write_value(w, out, &S_CRC16_OUT)?;
        Ok(())
    })
}
