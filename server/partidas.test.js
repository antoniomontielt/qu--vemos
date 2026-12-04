import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calcularFinalistas,
  calcularDesglosePuntos,
  combinarPreferencias,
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
