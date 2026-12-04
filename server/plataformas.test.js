import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    filtrarProveedoresPorRegion,
    ordenarProveedoresPorRegion,
} from './plataformas.js';

test('filtra proveedores por región y ordena por prioridad regional', () => {
    const proveedores = [
        { provider_id: 10, provider_name: 'Filmin', display_priorities: { ES: 4 } },
        { provider_id: 9, display_priorities: { US: 1 } },
        { provider_id: 8, provider_name: 'Netflix', display_priorities: { ES: 0 } },
        { provider_id: 12, provider_name: 'Apple TV', display_priorities: { ES: 0 } },
        { provider_id: 11 },
    ];

    assert.deepEqual(
        filtrarProveedoresPorRegion(proveedores, 'ES').map(({ provider_id }) => provider_id),
        [12, 8, 10],
    );
});

test('ordena proveedores con prioridad ausente al final', () => {
    const proveedores = [
        { provider_id: 8, provider_name: 'Zeta', display_priorities: { ES: 3 } },
        { provider_id: 9, provider_name: 'Alfa' },
        { provider_id: 10, provider_name: 'Beta', display_priorities: { ES: 1 } },
    ];

    assert.deepEqual(
        ordenarProveedoresPorRegion(proveedores, 'ES').map(({ provider_id }) => provider_id),
        [10, 8, 9],
    );
});
