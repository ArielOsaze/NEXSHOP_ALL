//! JS bindings for `utils/phoneNumber.js`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use wasm_bindgen::prelude::*;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;
pub mod utf16;

/// `normalizePhoneNumber`.
fn normalize_phone_number_inner(phone: String) -> Result<String, String> {
    let phone = crate::js::from_json(&phone)?;
    let out = port::normalize_phone_number(phone)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "normalizePhoneNumber")]
pub fn normalize_phone_number(phone: String) -> Result<String, JsError> {
    normalize_phone_number_inner(phone).map_err(|e| JsError::new(&e))
}

/// `toFonntePhone`.
fn to_fonnte_phone_inner(phone: String) -> Result<String, String> {
    let phone = crate::js::from_json(&phone)?;
    let out = port::to_fonnte_phone(phone)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "toFonntePhone")]
pub fn to_fonnte_phone(phone: String) -> Result<String, JsError> {
    to_fonnte_phone_inner(phone).map_err(|e| JsError::new(&e))
}

/// `toIpaymuPhone`.
fn to_ipaymu_phone_inner(phone: String) -> Result<String, String> {
    let phone = crate::js::from_json(&phone)?;
    let out = port::to_ipaymu_phone(phone)?;
    crate::js::to_json(&out)
}

#[wasm_bindgen(js_name = "toIpaymuPhone")]
pub fn to_ipaymu_phone(phone: String) -> Result<String, JsError> {
    to_ipaymu_phone_inner(phone).map_err(|e| JsError::new(&e))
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

static S_NORMALIZE_PHONE_NUMBER_0: wire::Schema = wire::Schema::Dyn;
static S_NORMALIZE_PHONE_NUMBER_OUT: wire::Schema = wire::Schema::Dyn;

/// `normalizePhoneNumber` over the binary wire.
#[wasm_bindgen(js_name = "normalizePhoneNumberWire")]
pub fn normalize_phone_number_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let phone: serde_json::Value = wire::read_value(r, &S_NORMALIZE_PHONE_NUMBER_0)?;
        let out = &port::normalize_phone_number(phone)?;
        wire::write_value(w, out, &S_NORMALIZE_PHONE_NUMBER_OUT)?;
        Ok(())
    })
}

static S_TO_FONNTE_PHONE_0: wire::Schema = wire::Schema::Dyn;
static S_TO_FONNTE_PHONE_OUT: wire::Schema = wire::Schema::Dyn;

/// `toFonntePhone` over the binary wire.
#[wasm_bindgen(js_name = "toFonntePhoneWire")]
pub fn to_fonnte_phone_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let phone: serde_json::Value = wire::read_value(r, &S_TO_FONNTE_PHONE_0)?;
        let out = &port::to_fonnte_phone(phone)?;
        wire::write_value(w, out, &S_TO_FONNTE_PHONE_OUT)?;
        Ok(())
    })
}

static S_TO_IPAYMU_PHONE_0: wire::Schema = wire::Schema::Dyn;
static S_TO_IPAYMU_PHONE_OUT: wire::Schema = wire::Schema::Dyn;

/// `toIpaymuPhone` over the binary wire.
#[wasm_bindgen(js_name = "toIpaymuPhoneWire")]
pub fn to_ipaymu_phone_wire(len: u32) -> Result<u32, JsError> {
    wire_io(len, |r, w| {
        let phone: serde_json::Value = wire::read_value(r, &S_TO_IPAYMU_PHONE_0)?;
        let out = &port::to_ipaymu_phone(phone)?;
        wire::write_value(w, out, &S_TO_IPAYMU_PHONE_OUT)?;
        Ok(())
    })
}
