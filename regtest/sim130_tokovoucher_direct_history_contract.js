"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const {
    buildDirectTokoVoucherHistoryOrder,
    normalizeTokoVoucherStatus,
    recordDirectTokoVoucherHistory
} = require("../nexshop-backend/services/tokovoucherDirectHistoryService");

const payload = {
    ref_id: "TV-MANUAL-20260913-001",
    produk: "ML86",
    price: "25000",
    status: "sukses",
    message: "Berhasil",
    sn: "[REDACTED]",
    trx_id: "TV-991"
};

async function main() {
    const order = buildDirectTokoVoucherHistoryOrder(payload);
    assert.deepStrictEqual(order, {
        id: "TV-MANUAL-20260913-001",
        user_id: null,
        kode_produk: "ML86",
        nama_produk: "ML86",
        tujuan: "Input langsung di TokoVoucher",
        target_kind: "external_manual",
        harga: 25000,
        status: "sukses",
        payment_method: "tokovoucher_direct",
        payment_provider: "tokovoucher",
        tv_ref_id: "TV-MANUAL-20260913-001",
        tv_trx_id: "TV-991",
        tv_sn: "[REDACTED]",
        tv_message: "Berhasil"
    });

    assert.strictEqual(normalizeTokoVoucherStatus("gagal"), "gagal");
    assert.strictEqual(normalizeTokoVoucherStatus("pending"), "processing");
    assert.strictEqual(normalizeTokoVoucherStatus(1), "sukses");
    assert.strictEqual(normalizeTokoVoucherStatus(0), "gagal");
    assert.throws(
        () => buildDirectTokoVoucherHistoryOrder({ ...payload, produk: "", price: -1 }),
        /produk|harga/i,
        "payload provider yang tidak lengkap tidak boleh tercatat"
    );

    const insertCalls = [];
    const createClient = {
        from(table) {
            assert.strictEqual(table, "topup_orders");
            return {
                insert(rows) {
                    insertCalls.push(rows);
                    return {
                        select() {
                            return {
                                maybeSingle: async () => ({ data: { id: rows[0].id, status: rows[0].status }, error: null })
                            };
                        }
                    };
                }
            };
        }
    };
    const created = await recordDirectTokoVoucherHistory(payload, createClient);
    assert.strictEqual(created.created, true);
    assert.strictEqual(insertCalls.length, 1);
    assert.strictEqual(insertCalls[0][0].user_id, null);
    assert.strictEqual(insertCalls[0][0].payment_method, "tokovoucher_direct");

    let fromCalls = 0;
    const duplicateClient = {
        from(table) {
            assert.strictEqual(table, "topup_orders");
            fromCalls += 1;
            if (fromCalls === 1) {
                return {
                    insert() {
                        return {
                            select() {
                                return { maybeSingle: async () => ({ data: null, error: { code: "23505" } }) };
                            }
                        };
                    }
                };
            }
            return {
                select() {
                    return {
                        eq() {
                            return {
                                maybeSingle: async () => ({ data: { id: payload.ref_id, status: "sukses" }, error: null })
                            };
                        }
                    };
                }
            };
        }
    };
    const duplicate = await recordDirectTokoVoucherHistory(payload, duplicateClient);
    assert.deepStrictEqual(duplicate, { created: false, order: { id: payload.ref_id, status: "sukses" } });

    const controllerSource = fs.readFileSync(path.join(__dirname, "..", "nexshop-backend", "controllers", "topupController.js"), "utf8");
    assert.match(controllerSource, /recordDirectTokoVoucherHistory/, "webhook harus mengimpor pencatat transaksi Tokcer langsung");
    assert.match(
        controllerSource,
        /if \(!existingOrder\)[\s\S]{0,900}recordDirectTokoVoucherHistory\(body\)/,
        "webhook tanpa order NexShop harus dicatat sebagai riwayat Tokcer langsung"
    );

    console.log("PASS sim130_tokovoucher_direct_history_contract");
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
