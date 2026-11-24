//! JS bindings for `utils/qrisDinamis.js`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;
pub mod utf16;

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unknown panic".into())
}

#[allow(dead_code)]
fn run<T>(f: impl FnOnce() -> Result<T, String>) -> napi::Result<T> {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(result) => result.map_err(napi::Error::from_reason),
        Err(payload) => Err(napi::Error::from_reason(format!(
            "Rust panic: {}",
            panic_message(&*payload)
        ))),
    }
}

/// `bikinQrisDinamis`.
#[napi(js_name = "bikinQrisDinamis")]
pub fn bikin_qris_dinamis(payload_statis: String, nominal: String) -> napi::Result<String> {
    run(move || {
        let payload_statis = crate::js::from_json(&payload_statis)?;
        let nominal = crate::js::from_json(&nominal)?;
        let out = port::bikin_qris_dinamis(payload_statis, nominal)?;
        crate::js::to_json(&out)
    })
}

/// `validasiQris`.
#[napi(js_name = "validasiQris")]
pub fn validasi_qris(payload: String) -> napi::Result<String> {
    run(move || {
        let payload = crate::js::from_json(&payload)?;
        let out = port::validasi_qris(payload)?;
        crate::js::to_json(&out)
    })
}

/// `bacaNominal`.
#[napi(js_name = "bacaNominal")]
pub fn baca_nominal(payload: String) -> napi::Result<String> {
    run(move || {
        let payload = crate::js::from_json(&payload)?;
        let out = port::baca_nominal(payload)?;
        crate::js::to_json(&out)
    })
}

/// `crc16`.
#[napi(js_name = "crc16")]
pub fn crc16(str: String) -> napi::Result<String> {
    run(move || {
        let str = crate::js::from_json(&str)?;
        let out = port::crc16(str)?;
        crate::js::to_json(&out)
    })
}

// ---- the binary wire ------------------------------------------------------------------------

type WireBuffers = (
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint32Array,
);

thread_local! {
    static WIRE: std::cell::RefCell<Option<WireBuffers>> = const { std::cell::RefCell::new(None) };
    static PENDING: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
    static SCRATCH: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// Registers the argument, result and argument-length buffers `index.cjs` uses.
#[napi(js_name = "rustAnythingWireInit")]
pub fn rust_anything_wire_init(
    input: napi::bindgen_prelude::Uint8Array,
    output: napi::bindgen_prelude::Uint8Array,
    len: napi::bindgen_prelude::Uint32Array,
) {
    WIRE.with(|w| *w.borrow_mut() = Some((input, output, len)));
}

/// Copies a result that did not fit into the (now larger) result buffer.
#[napi(js_name = "rustAnythingWireFlush")]
pub fn rust_anything_wire_flush() -> f64 {
    let bytes = PENDING.with(|p| std::mem::take(&mut *p.borrow_mut()));
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        let Some((_, output, _)) = w.as_mut() else {
            return -1.0;
        };
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = bytes.len().min(out.len());
        out[..n].copy_from_slice(&bytes[..n]);
        n as f64
    })
}

/// Reads the argument bytes (`wLen[0]` of them), runs `f`, and writes its result; a negative
/// return is the size of a result that did not fit, kept for `rustAnythingWireFlush`.
fn wire_io(
    f: impl FnOnce(&mut wire::Reader, &mut wire::Writer) -> Result<(), String>,
) -> napi::Result<f64> {
    WIRE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let Some((input, output, len)) = guard.as_mut() else {
            return Err(napi::Error::from_reason(
                "rust-anything: the wire buffers are not registered",
            ));
        };
        let len = (len.first().copied().unwrap_or(0) as usize).min(input.len());
        let mut w = wire::Writer(SCRATCH.with(|s| std::mem::take(&mut *s.borrow_mut())));
        w.0.clear();
        let result = run(|| f(&mut wire::Reader::new(&input[..len]), &mut w));
        let keep = |w: wire::Writer| SCRATCH.with(|s| *s.borrow_mut() = w.0);
        match result {
            // A result of another shape than the TS type: JS runs the call through JSON.
            Err(e) if e.reason.starts_with(wire::MISMATCH) => {
                keep(w);
                return Ok(f64::NAN);
            }
            Err(e) => {
                keep(w);
                let mut m = wire::Writer::default();
                m.string16(&e.reason);
                // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
                let out = unsafe { output.as_mut() };
                if m.0.len() > out.len() {
                    return Err(e);
                }
                out[..m.0.len()].copy_from_slice(&m.0);
                return Ok(f64::INFINITY);
            }
            Ok(()) => {}
        }
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = w.0.len();
        if n > out.len() {
            PENDING.with(|p| *p.borrow_mut() = w.0);
            return Ok(-(n as f64));
        }
        out[..n].copy_from_slice(&w.0);
        keep(w);
        Ok(n as f64)
    })
}

static S_BIKIN_QRIS_DINAMIS_0: wire::Schema = wire::Schema::Dyn;
static S_BIKIN_QRIS_DINAMIS_1: wire::Schema = wire::Schema::Dyn;
static S_BIKIN_QRIS_DINAMIS_OUT: wire::Schema = wire::Schema::Dyn;

/// `bikinQrisDinamis` over the binary wire.
#[napi(js_name = "bikinQrisDinamisWire")]
pub fn bikin_qris_dinamis_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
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
#[napi(js_name = "validasiQrisWire")]
pub fn validasi_qris_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let payload: serde_json::Value = wire::read_value(r, &S_VALIDASI_QRIS_0)?;
        let out = &port::validasi_qris(payload)?;
        wire::write_value(w, out, &S_VALIDASI_QRIS_OUT)?;
        Ok(())
    })
}

static S_BACA_NOMINAL_0: wire::Schema = wire::Schema::Dyn;
static S_BACA_NOMINAL_OUT: wire::Schema = wire::Schema::Dyn;

/// `bacaNominal` over the binary wire.
#[napi(js_name = "bacaNominalWire")]
pub fn baca_nominal_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let payload: serde_json::Value = wire::read_value(r, &S_BACA_NOMINAL_0)?;
        let out = &port::baca_nominal(payload)?;
        wire::write_value(w, out, &S_BACA_NOMINAL_OUT)?;
        Ok(())
    })
}

static S_CRC16_0: wire::Schema = wire::Schema::Dyn;
static S_CRC16_OUT: wire::Schema = wire::Schema::Dyn;

/// `crc16` over the binary wire.
#[napi(js_name = "crc16Wire")]
pub fn crc16_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let str: serde_json::Value = wire::read_value(r, &S_CRC16_0)?;
        let out = &port::crc16(str)?;
        wire::write_value(w, out, &S_CRC16_OUT)?;
        Ok(())
    })
}
