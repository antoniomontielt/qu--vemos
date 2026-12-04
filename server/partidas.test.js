import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calcularFinalistas,
  calcularDesglosePuntos,
  combinarPreferencias,
  combinarPreferenciasPartida,
  estadoTrasRonda1,
  estadoTrasRonda2,
  normalizarPaginasUsadas,
  validarPreferencias,
} from './partidas.js';

test('mantiene todas las opciones que gustan a ambos', () => {
  const resultado = calcularFinalistas([10, 20, 30], [
    { tarjeta_id: 10, tipo: 'like' },
    { tarjeta_id: 10, tipo: 'like' },
    { tarjeta_id: 20, tipo: 'like' },
    { tarjeta_id: 20, tipo: 'like' },
    { tarjeta_id: 30, tipo: 'like' },
    { tarjeta_id: 30, tipo: 'no' },
  ]);

  assert.deepEqual(resultado, { ids: [10, 20], repescadas: false });
});

test('repesca las opciones con un solo me gusta si no hay coincidencias mutuas', () => {
  const resultado = calcularFinalistas([10, 20, 30], [
    { tarjeta_id: 10, tipo: 'like' },
    { tarjeta_id: 10, tipo: 'no' },
    { tarjeta_id: 20, tipo: 'no' },
    { tarjeta_id: 20, tipo: 'like' },
    { tarjeta_id: 30, tipo: 'no' },
    { tarjeta_id: 30, tipo: 'no' },
  ]);

  assert.deepEqual(resultado, { ids: [10, 20], repescadas: true });
});

test('no produce finalistas si nadie marca me gusta', () => {
  const resultado = calcularFinalistas([10], [
    { tarjeta_id: 10, tipo: 'no' },
    { tarjeta_id: 10, tipo: 'no' },
  ]);

  assert.deepEqual(resultado, { ids: [], repescadas: false });
});

test('elige el estado final según el número de finalistas', () => {
  assert.equal(estadoTrasRonda2([]), 'sin_finalistas');
  assert.equal(estadoTrasRonda2([10]), 'resultado');
  assert.equal(estadoTrasRonda2([10, 20]), 'ronda3');
});

test('no avanza a ronda 2 hasta que ambas personas votan todas las tarjetas', () => {
  const votos = [];
  for (let tarjetaId = 1; tarjetaId <= 5; tarjetaId++) {
    votos.push(
      { tarjeta_id: tarjetaId, tipo: 'like' },
      { tarjeta_id: tarjetaId, tipo: 'like' }
    );
  }
  votos.push({ tarjeta_id: 6, tipo: 'like' });

  assert.equal(estadoTrasRonda1(6, votos), null);
});

test('avanza tras completar todos los votos si hay suficientes coincidencias', () => {
  const votos = [];
  for (let tarjetaId = 1; tarjetaId <= 3; tarjetaId++) {
    votos.push(
      { tarjeta_id: tarjetaId, tipo: 'like' },
      { tarjeta_id: tarjetaId, tipo: 'like' }
    );
  }
  for (let tarjetaId = 4; tarjetaId <= 5; tarjetaId++) {
    votos.push(
      { tarjeta_id: tarjetaId, tipo: 'no' },
      { tarjeta_id: tarjetaId, tipo: 'no' }
    );
  }

  assert.equal(estadoTrasRonda1(5, votos), 'ronda2');
});

test('solo amplía la ronda 1 después de resolver todas las tarjetas', () => {
  const votos = [];
  for (let tarjetaId = 1; tarjetaId <= 5; tarjetaId++) {
    votos.push(
      { tarjeta_id: tarjetaId, tipo: 'no' },
      { tarjeta_id: tarjetaId, tipo: 'no' }
    );
  }

  assert.equal(estadoTrasRonda1(5, votos), 'ronda1_ampliar');
});

test('continúa la ampliación después de las páginas iniciales', () => {
  assert.equal(normalizarPaginasUsadas(0), 3);
  assert.equal(normalizarPaginasUsadas(6), 6);
});

test('desglosa los puntos de ranking, superlikes y ya vista', () => {
  const desglose = calcularDesglosePuntos(3, [
    { numero: 1, posicion: 1 },
    { numero: 2, posicion: 3 },
  ], [
    { numero: 1, tipo: 'super' },
    { numero: 2, tipo: 'seen' },
  ]);

  assert.deepEqual(desglose, {
    posiciones: [
      { jugador: 1, posicion: 1, puntos: 3 },
      { jugador: 2, posicion: 3, puntos: 1 },
    ],
    puntosRanking: 4,
    superlikes: 1,
    puntosSuperlikes: 2,
    vistosPor: [2],
    puntosYaVista: -1,
    puntos: 5,
  });
});

test('aplica una sola penalización aunque ambos la hayan visto', () => {
  const desglose = calcularDesglosePuntos(1, [], [
    { numero: 1, tipo: 'seen' },
    { numero: 2, tipo: 'seen' },
  ]);

  assert.equal(desglose.puntosYaVista, -1);
});

test('valida que un género no pueda incluirse y excluirse a la vez', () => {
  assert.equal(validarPreferencias({
    tipo: 'movie',
    generos: [28],
    generosExcluidos: [28],
    duracionMax: 120,
    plataformas: [8],
  }), 'No puedes incluir y excluir el mismo género');
});

test('permite preferencias sin filtro de plataformas', () => {
  assert.equal(validarPreferencias({
    tipo: 'movie',
    generos: [28],
    generosExcluidos: [],
    duracionMax: 120,
    plataformas: [],
  }), null);
});

test('solo el anfitrión puede seleccionar plataformas', () => {
  const preferencias = {
    tipo: 'movie',
    generos: [28],
    generosExcluidos: [],
    duracionMax: 120,
    plataformas: [8],
  };

  assert.equal(validarPreferencias(preferencias, 1), null);
  assert.equal(validarPreferencias({ ...preferencias, plataformas: [] }, 2), null);
  assert.equal(
    validarPreferencias(preferencias, 2),
    'Solo el anfitrión puede seleccionar plataformas',
  );
});

test('combina los géneros excluidos de ambos jugadores', () => {
  const resultado = combinarPreferencias({
    tipo: 'movie',
    generos: [28, 18],
    generosExcluidos: [16],
    duracionMax: 150,
    plataformas: [8],
  }, {
    tipo: 'movie',
    generos: [28, 18],
    generosExcluidos: [53],
    duracionMax: 120,
    plataformas: [8],
  });

  assert.deepEqual(resultado.filtros, {
    tipo: 'movie',
    generos: [28, 18],
    generosExcluidos: [16, 53],
    duracionMax: 120,
    plataformas: [8],
  });
});

test('combina plataformas con la lista vacía como ausencia de filtro', () => {
  const base = {
    tipo: 'movie',
    generos: [28],
    generosExcluidos: [],
    duracionMax: 150,
  };

  assert.deepEqual(combinarPreferencias({
    ...base,
    plataformas: [],
  }, {
    ...base,
    plataformas: [],
  }).filtros.plataformas, []);

  assert.deepEqual(combinarPreferencias({
    ...base,
    plataformas: [],
  }, {
    ...base,
    plataformas: [8],
  }).filtros.plataformas, [8]);
});

test('usa las plataformas del anfitrión aunque el invitado conserve una selección anterior', () => {
  const base = {
    tipo: 'movie',
    generos: [28],
    generosExcluidos: [],
    duracionMax: 150,
  };

  assert.deepEqual(combinarPreferenciasPartida({
    ...base,
    plataformas: [8, 9],
  }, {
    ...base,
    plataformas: [10],
  }).filtros.plataformas, [8, 9]);
});

test('pide ajustar preferencias si no quedan géneros compartidos elegibles', () => {
  const resultado = combinarPreferencias({
    tipo: 'movie',
    generos: [28],
    generosExcluidos: [],
    duracionMax: 150,
    plataformas: [8],
  }, {
    tipo: 'movie',
    generos: [18],
    generosExcluidos: [28],
    duracionMax: 120,
    plataformas: [8],
  });

  assert.deepEqual(resultado, { conflictos: ['generos'] });
});
