-- Requires 033 and the existing product_action_history table. Inspect that table's
-- product_ids / before_rows / after_rows types in the target project before applying.
-- This RPC is one PostgreSQL transaction: any exception rolls back all product edits
-- AND history changes. Do not wrap it in a per-200 client update loop.
-- The regex below intentionally admits a subset of the JS classifier's positives;
-- SQL may reject a JS-approved row but must never accept a known exclusion.
-- Validate this classification against real supplier descriptions in a disposable DB.
CREATE OR REPLACE FUNCTION public.apply_smart_activation_batch(
    p_before_rows jsonb, p_after_rows jsonb, p_admin_email text, p_label text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    v_count integer;
    v_updated integer;
    v_inserted integer;
    v_row record;
    v_history public.product_action_history%ROWTYPE;
    v_ids jsonb;
    v_history_id text;
    v_now timestamptz := clock_timestamp();
    v_desc text;
    v_positive boolean;
    v_excluded boolean;
BEGIN
    -- INVOKER makes the authenticated DB role authoritative, not a forgeable
    -- request claim. Reject privileged direct sessions that are not service_role.
    IF current_user IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
    END IF;
    IF p_before_rows IS NULL OR p_after_rows IS NULL
       OR jsonb_typeof(p_before_rows) <> 'array' OR jsonb_typeof(p_after_rows) <> 'array'
       OR jsonb_array_length(p_before_rows) <> jsonb_array_length(p_after_rows)
       OR jsonb_array_length(p_before_rows) = 0
       OR nullif(btrim(p_admin_email), '') IS NULL
       OR nullif(btrim(p_label), '') IS NULL THEN
        RAISE EXCEPTION 'invalid smart activation payload';
    END IF;
    v_count := jsonb_array_length(p_before_rows);
    -- Lock history BEFORE product rows so pruning cannot race another writer's
    -- insert. Legacy multi-request logAction/undo/redo are still non-atomic and
    -- need their own migration before global history consistency is guaranteed.
    LOCK TABLE public.product_action_history IN SHARE ROW EXCLUSIVE MODE;

    IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_before_rows) WITH ORDINALITY b(row, ord)
        FULL JOIN jsonb_array_elements(p_after_rows) WITH ORDINALITY a(row, ord) USING (ord)
        WHERE jsonb_typeof(b.row) IS DISTINCT FROM 'object'
           OR jsonb_typeof(a.row) IS DISTINCT FROM 'object'
           OR jsonb_typeof(b.row->'id') IS NULL
           OR jsonb_typeof(b.row->'id') NOT IN ('number', 'string')
           OR jsonb_typeof(a.row->'id') IS NULL
           OR jsonb_typeof(a.row->'id') NOT IN ('number', 'string')
           OR nullif(btrim(b.row->>'id'), '') IS NULL
           OR b.row->>'id' IS DISTINCT FROM a.row->>'id'
           OR jsonb_typeof(b.row->'is_active') IS DISTINCT FROM 'boolean'
           OR jsonb_typeof(a.row->'is_active') IS DISTINCT FROM 'boolean'
           OR (b.row ? 'harga_jual') IS DISTINCT FROM (a.row ? 'harga_jual')
           OR (b.row ? 'harga_jual' AND
               (jsonb_typeof(b.row->'harga_jual') IS DISTINCT FROM 'number'
                OR jsonb_typeof(a.row->'harga_jual') IS DISTINCT FROM 'number'))
           OR (SELECT count(*) FROM jsonb_object_keys(b.row) k
               WHERE k NOT IN ('id', 'is_active', 'harga_jual')) > 0
           OR (SELECT count(*) FROM jsonb_object_keys(a.row) k
               WHERE k NOT IN ('id', 'is_active', 'harga_jual')) > 0
    ) THEN
        RAISE EXCEPTION 'invalid smart activation row shape';
    END IF;
    IF (SELECT count(DISTINCT row->>'id') FROM jsonb_array_elements(p_after_rows) t(row)) <> v_count THEN
        RAISE EXCEPTION 'duplicate product id';
    END IF;
    -- Never trust the caller's before image or its chosen activated IDs.
    -- Hold locks until commit so supplier sync cannot invalidate the evidence
    -- between this check and the update. The inner join omits missing IDs;
    -- compare row count before touching anything.
    IF (SELECT count(*) FROM public.topup_products p
        JOIN jsonb_array_elements(p_after_rows) a(row) ON p.id::text = a.row->>'id') <> v_count THEN
        RAISE EXCEPTION 'product missing';
    END IF;
    FOR v_row IN
        SELECT b.row AS before_row, a.row AS after_row,
               p.id AS product_id, p.is_active, p.harga_jual,
               p.kode_produk, p.supplier_sku, p.supplier_description,
               p.supplier_region_checked_at, p.source_status
        FROM jsonb_array_elements(p_before_rows) WITH ORDINALITY b(row, ord)
        JOIN jsonb_array_elements(p_after_rows) WITH ORDINALITY a(row, ord) USING (ord)
        JOIN public.topup_products p ON p.id::text = b.row->>'id'
        ORDER BY p.id
        FOR UPDATE OF p
    LOOP
        IF v_row.product_id IS NULL THEN
            RAISE EXCEPTION 'product missing';
        END IF;
        IF v_row.is_active IS DISTINCT FROM (v_row.before_row->>'is_active')::boolean
           OR (v_row.before_row ? 'harga_jual' AND
               coalesce(v_row.harga_jual, 0) IS DISTINCT FROM (v_row.before_row->>'harga_jual')::numeric) THEN
            RAISE EXCEPTION 'stale smart activation snapshot for id %', v_row.product_id;
        END IF;
        IF v_row.after_row->>'is_active' = 'true' THEN
            v_desc := pg_catalog.lower(pg_catalog.normalize(coalesce(v_row.supplier_description, ''), NFKC));
            v_positive := v_desc ~ '(^|[^[:alnum:]_])(region|regional|wilayah|server|khusus|untuk|only|hanya|negara)[[:space:]]*[:=-]?[[:space:]]*indonesia([^[:alpha:]]|$)'
                       OR v_desc ~ '(^|[^[:alnum:]_])indonesia[[:space:]]+(region|regional|wilayah|server)([^[:alpha:]]|$)';
            v_excluded := v_desc ~ '(^|[^[:alnum:]_])(tidak|nggak|ga|gak|bukan|exclude|excluding|except|kecuali|non)([[:space:]]+(bisa|dapat|untuk|ke|di|melayani|support|mendukung|berlaku|region|regional|wilayah|server)){0,5}[[:space:]]+indonesia([^[:alpha:]]|$)'
                       OR v_desc ~ '(^|[^[:alnum:]_])(region|regional|wilayah|server|khusus|untuk|only|hanya|negara)[[:space:]]*[:=-]?[[:space:]]*(malaysia|filipina|philippines|vietnam|singapore|singapura|thailand|global|worldwide|internasional|international|brunei|brazil|brasil|india|turki|turkey|myanmar|kamboja|cambodia|laos|taiwan|hong[[:space:]]*kong|korea|japan|jepang|china|tiongkok|sea)([^[:alpha:]]|$)'
                       OR v_desc ~ '(^|[^[:alnum:]_])(malaysia|filipina|philippines|vietnam|singapore|singapura|thailand|global|worldwide|internasional|international|brunei|brazil|brasil|india|turki|turkey|myanmar|kamboja|cambodia|laos|taiwan|hong[[:space:]]*kong|korea|japan|jepang|china|tiongkok|sea)[[:space:]]+(region|regional|wilayah|server)([^[:alpha:]]|$)'
                       OR v_desc ~ '(^|[^[:alnum:]_])(global|worldwide|internasional|international)([^[:alpha:]]|$)'
                       OR v_desc ~ '(^|[^[:alnum:]_])(region|regional|wilayah|server|khusus|untuk|only|hanya|negara)[[:space:]]*[:=-]?[[:space:]]*indonesia[[:space:]]*(dan|atau|&|,|/)[[:space:]]*(malaysia|filipina|philippines|vietnam|singapore|singapura|thailand|global|worldwide|internasional|international|brunei|brazil|brasil|india|turki|turkey|myanmar|kamboja|cambodia|laos|taiwan|hong[[:space:]]*kong|korea|japan|jepang|china|tiongkok|sea)([^[:alpha:]]|$)';
            IF v_row.source_status IS DISTINCT FROM 'active'
               OR v_row.supplier_sku IS NULL OR v_row.supplier_sku <> v_row.kode_produk
               OR nullif(btrim(v_row.kode_produk), '') IS NULL
               OR v_row.supplier_region_checked_at IS NULL
               OR v_row.supplier_region_checked_at > v_now
               OR v_row.supplier_region_checked_at < v_now - interval '7 days'
               OR NOT v_positive OR v_excluded THEN
                RAISE EXCEPTION 'activation lacks current exact-SKU Indonesia evidence for id %', v_row.product_id;
            END IF;
            IF (v_row.after_row ? 'harga_jual') AND (v_row.after_row->>'harga_jual')::numeric <= 0 THEN
                RAISE EXCEPTION 'activated product must have positive sale price';
            END IF;
            IF NOT (v_row.after_row ? 'harga_jual') AND coalesce(v_row.harga_jual, 0) <= 0 THEN
                RAISE EXCEPTION 'activated product must have positive sale price';
            END IF;
        END IF;
        IF (v_row.after_row->>'is_active')::boolean IS NOT DISTINCT FROM v_row.is_active
           AND (NOT (v_row.after_row ? 'harga_jual') OR
                (v_row.after_row->>'harga_jual')::numeric IS NOT DISTINCT FROM v_row.harga_jual) THEN
            RAISE EXCEPTION 'unchanged row in smart activation payload';
        END IF;
    END LOOP;

    UPDATE public.topup_products p
       SET is_active = (a.row->>'is_active')::boolean,
           harga_jual = CASE WHEN a.row ? 'harga_jual' THEN (a.row->>'harga_jual')::numeric ELSE p.harga_jual END,
           updated_at = v_now
      FROM jsonb_array_elements(p_after_rows) a(row)
     WHERE p.id::text = a.row->>'id';
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> v_count THEN
        RAISE EXCEPTION 'smart activation update count mismatch';
    END IF;
    SELECT jsonb_agg(row->'id') INTO v_ids FROM jsonb_array_elements(p_after_rows) t(row);
    -- jsonb_populate_record converts JSON arrays to either native SQL arrays
    -- or jsonb columns, depending on the pre-existing history schema. Use
    -- normal column defaults for history id/created_at rather than a populated
    -- composite's NULL fields.
    SELECT * INTO v_history FROM jsonb_populate_record(NULL::public.product_action_history,
        jsonb_build_object('action', 'smart_activate', 'label', p_label,
          'product_ids', v_ids, 'before_rows', p_before_rows,
          'after_rows', p_after_rows, 'status', 'active', 'admin_email', p_admin_email));
    INSERT INTO public.product_action_history
        (action, label, product_ids, before_rows, after_rows, status, admin_email)
    VALUES (v_history.action, v_history.label, v_history.product_ids,
            v_history.before_rows, v_history.after_rows, v_history.status, v_history.admin_email)
    RETURNING id::text INTO v_history_id;
    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    IF v_inserted <> 1 OR v_history_id IS NULL THEN RAISE EXCEPTION 'smart activation history insert failed'; END IF;
    DELETE FROM public.product_action_history WHERE status = 'undone';
    -- Restrict pruning to committed active history. Timestamp ties cannot
    -- remove the newly inserted entry, even when created_at has low precision.
    DELETE FROM public.product_action_history
     WHERE id IN (SELECT id FROM public.product_action_history
                  WHERE status = 'active' AND id::text <> v_history_id
                  ORDER BY created_at DESC, id DESC OFFSET 49);
    RETURN jsonb_build_object('updated', v_updated, 'history_written', true, 'history_id', v_history_id);
END;
$function$;

-- PostgreSQL grants EXECUTE to PUBLIC by default for new functions. Revoke
-- explicit API grants too (a PUBLIC revoke alone does not cancel them).
REVOKE ALL ON FUNCTION public.apply_smart_activation_batch(jsonb, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_smart_activation_batch(jsonb, jsonb, text, text) TO service_role;
