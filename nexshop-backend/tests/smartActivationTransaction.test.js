const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const sql = fs.readFileSync(path.join(__dirname, '../migrations/034_atomic_smart_activation.sql'), 'utf8');

test('RPC is service-only, invoker hardened, and has no dynamic SQL', () => {
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.apply_smart_activation_batch\(\s*p_before_rows jsonb, p_after_rows jsonb, p_admin_email text, p_label text\s*\)/i);
    assert.match(sql, /SECURITY INVOKER\s+SET search_path = pg_catalog, public/i);
    assert.match(sql, /current_user\s+IS DISTINCT FROM 'service_role'/i);
    assert.match(sql, /REVOKE ALL ON FUNCTION public\.apply_smart_activation_batch\(jsonb, jsonb, text, text\) FROM PUBLIC, anon, authenticated/i);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.apply_smart_activation_batch\(jsonb, jsonb, text, text\) TO service_role/i);
    assert.doesNotMatch(sql.slice(sql.indexOf('AS $function$'), sql.indexOf('$function$;')), /\bEXECUTE\s+(?:format\s*\(|\w+)/i);
});

test('preflight rejects missing or duplicate IDs, changed before values, and invalid target state', () => {
    assert.match(sql, /jsonb_array_length\(p_before_rows\)\s*<>\s*jsonb_array_length\(p_after_rows\)/i);
    assert.match(sql, /count\(DISTINCT row->>'id'\)/i);
    assert.match(sql, /FOR UPDATE OF p/i);
    assert.match(sql, /IS DISTINCT FROM/i);
    assert.match(sql, /source_status\s+IS DISTINCT FROM\s+'active'/i);
    assert.match(sql, /supplier_sku\s*<>\s*v_row\.kode_produk/i);
    assert.match(sql, /supplier_region_checked_at/i);
    assert.match(sql, /supplier_description/i);
    assert.match(sql, /region|server/i);
});

test('updates and audit are in one function transaction; old history is pruned only after insertion', () => {
    const update = sql.indexOf('UPDATE public.topup_products');
    const insert = sql.indexOf('INSERT INTO public.product_action_history');
    const prune = sql.indexOf('DELETE FROM public.product_action_history');
    assert.ok(update > 0 && insert > update && prune > insert);
    assert.match(sql, /GET DIAGNOSTICS v_updated = ROW_COUNT/i);
    assert.match(sql, /GET DIAGNOSTICS v_inserted = ROW_COUNT/i);
    assert.match(sql, /LOCK TABLE public\.product_action_history IN SHARE ROW EXCLUSIVE MODE/i);
    assert.match(sql, /RETURNING id::text INTO v_history_id/i);
    assert.match(sql, /id::text <> v_history_id[\s\S]*OFFSET 49/i);
    assert.match(sql, /RAISE EXCEPTION/i);
    assert.match(sql, /jsonb_populate_record\(NULL::public\.product_action_history/i);
    assert.doesNotMatch(sql, /EXCEPTION\s+WHEN\s+OTHERS/is);
});
