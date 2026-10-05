const test = require('node:test');
const assert = require('node:assert/strict');
const { isSellablePortalProduct, PORTAL_PRODUCT_COLUMNS, formatPortalProduct } = require('../services/resellerCatalogService');

const eligible = { id: 1, kode_produk: 'ML5', supplier_sku: 'ML5', supplier_description: 'REGION INDONESIA', source_status: 'active', is_active: true, nama: 'Mobile Legends 5 Diamonds', kategori: 'Gaming', harga_beli: 1000, harga_jual: 1500 };

test('reseller portal and API require exact-SKU positive Indonesia evidence', () => {
    assert.equal(isSellablePortalProduct(eligible), true);
    for (const changed of [
        { supplier_sku: 'ML6' }, { supplier_description: null },
        { supplier_description: 'REGION MALAYSIA' }, { source_status: null },
        { source_status: 'inactive' }, { is_active: false }
    ]) assert.equal(isSellablePortalProduct({ ...eligible, ...changed }), false, JSON.stringify(changed));
    assert.match(PORTAL_PRODUCT_COLUMNS, /supplier_sku/);
    assert.match(PORTAL_PRODUCT_COLUMNS, /supplier_description/);
    const publicProduct = formatPortalProduct(eligible, { isReseller: false });
    assert.ok(publicProduct);
    assert.equal(Object.hasOwn(publicProduct, 'supplier_description'), false);
});
