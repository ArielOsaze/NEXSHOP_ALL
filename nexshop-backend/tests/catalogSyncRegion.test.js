const assert = require('node:assert/strict');
const test = require('node:test');
const { prepareSupplierRegionCatalog } = require('../services/catalogService');

test('preflight quarantines absent descriptions instead of trusting names', () => {
    const { eligible, rejected } = prepareSupplierRegionCatalog([{ code: 'MLBB5', name: 'Region Indonesia' }]);
    assert.deepEqual(eligible, []);
    assert.deepEqual(rejected.map(x => x.code), ['MLBB5']);
});

test('preflight partitions exact SKU descriptions and refuses duplicate conflicting supplier SKU', () => {
    const { eligible, rejected } = prepareSupplierRegionCatalog([
        { code: 'MLBB5', description: 'REGION INDONESIA' },
        { code: 'MY5', description: 'REGION MALAYSIA' },
        { code: 'ID5', description: 'id tujuan' }
    ]);
    assert.deepEqual(eligible.map(x => x.code), ['MLBB5']);
    assert.deepEqual(rejected.map(x => x.code), ['MY5', 'ID5']);
    assert.throws(() => prepareSupplierRegionCatalog([{ code: 'X', description: 'REGION INDONESIA' }, { code: 'X', description: 'REGION MALAYSIA' }]), /duplicate/i);
});


