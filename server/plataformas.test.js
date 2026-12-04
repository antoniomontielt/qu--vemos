import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filtrarProveedoresPorRegion } from './plataformas.js';

test('filtra proveedores por región y conserva prioridades con valor cero', () => {
    const proveedores = [
        { provider_id: 8, display_priorities: { ES: 0 } },
        { provider_id: 9, display_priorities: { US: 1 } },
        { provider_id: 10, display_priorities: { ES: 4 } },
        { provider_id: 11 },
    ];

    assert.deepEqual(
        filtrarProveedoresPorRegion(proveedores, 'ES').map(({ provider_id }) => provider_id),
        [8, 10],
    );
});
