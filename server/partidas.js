import { randomInt, randomUUID } from "node:crypto";
import { pool } from "./db.js";
import { buscarTitulos } from "./catalogo.js";

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function generarCodigo(){
    let codigo = '';
    for (let i = 0; i < 6; i++) {
        codigo += ALFABETO[randomInt(ALFABETO.length)];
    }
    return codigo;
}

export async function crearPartida() {
    for (let intento = 0; intento < 5; intento++) {
        const codigo = generarCodigo();
        try {
            const [resultado] = await pool.query(
                'INSERT INTO partidas (codigo) VALUES (?)',
                [codigo]
            );
            const token = randomUUID();
            await pool.query(
                'INSERT INTO jugadores (partida_id, numero, token) VALUES (?, 1, ?)',
                [resultado.insertId, token]
            );
            return {codigo, token};
        } catch  (error) {
            if (error.code !== 'ER_DUP_ENTRY') throw error;
        }
    }

    throw new Error('No se pudo generar un código único');
}

export async function unirsePartida(codigo) {
    const codigoNormalizado = codigo.toUpperCase();

    const [partidas] = await pool.query(
        'SELECT id FROM partidas WHERE codigo = ?',
        [codigoNormalizado]
    );
    if (partidas.length === 0) return { error: 'NO_EXISTE' };

    const partidaId = partidas[0].id;
    const [jugadores] = await pool.query(
        'SELECT COUNT(*) AS total FROM jugadores WHERE partida_id = ?',
        [partidaId]
    );
    if (jugadores[0].total >= 2) return { error: 'LLENA' };

    const token = randomUUID();
    await pool.query(
        'INSERT INTO jugadores (partida_id, numero, token) VALUES (?, 2, ?)',
        [partidaId, token]
    );
    return { codigo: codigoNormalizado, token };
}

const TIPOS_VALIDOS = [ 'movie', 'tv' ];

export function validarPreferencias(datos, numeroJugador) {
    const { tipo, generos, generosExcluidos = [], duracionMax, plataformas } = datos ?? {};

    if (!TIPOS_VALIDOS.includes(tipo)) {
        return 'Elige al menos un tipo (movie o tv)';
    }

    if (!Array.isArray(generos) || generos.length === 0 || !generos.every(Number.isInteger)) {
        return 'Elige al menos un género';
    }

    if (!Array.isArray(generosExcluidos) || !generosExcluidos.every(Number.isInteger)) {
        return 'Los géneros excluidos no son válidos';
    }

    if (generos.some((genero) => generosExcluidos.includes(genero))) {
        return 'No puedes incluir y excluir el mismo género';
    }

    if (!Number.isInteger(duracionMax) || duracionMax < 30 || duracionMax > 600) {
        return 'La duración máxima no es válida';
    }

    if (!Array.isArray(plataformas) || !plataformas.every(Number.isInteger)) {
        return 'Las plataformas no son válidas';
    }
    if (numeroJugador !== undefined && numeroJugador !== 1 && plataformas.length > 0) {
        return 'Solo el anfitrión puede seleccionar plataformas';
    }
    return null;
}

export async function guardarPreferencias(jugador, preferencias) {
    await pool.query(
        'UPDATE jugadores SET preferencias = ? WHERE id = ?',
        [JSON.stringify(preferencias), jugador.id]
    );
    await pool.query(
        'UPDATE partidas SET actualizada_en = CURRENT_TIMESTAMP WHERE id = ?',
        [jugador.partida_id]
    );
}

export async function obtenerEstado(jugador) {
  const [jugadores] = await pool.query(
    'SELECT id, numero, preferencias FROM jugadores WHERE partida_id = ?',
    [jugador.partida_id]
  );

  const yo = jugadores.find((j) => j.numero === jugador.numero);
  const otro = jugadores.find((j) => j.numero !== jugador.numero);
  const anfitrion = jugadores.find((j) => j.numero === 1);
  const invitado = jugadores.find((j) => j.numero === 2);
  const preferenciasYo = yo.preferencias ? JSON.parse(yo.preferencias) : null;
  const preferenciasAnfitrion = anfitrion?.preferencias
    ? JSON.parse(anfitrion.preferencias)
    : null;
  const preferenciasInvitado = invitado?.preferencias
    ? JSON.parse(invitado.preferencias)
    : null;

  let conflictos = [];
  if (jugador.estado === 'sin_coincidencia' && preferenciasAnfitrion && preferenciasInvitado) {
    const resultado = combinarPreferenciasPartida(preferenciasAnfitrion, preferenciasInvitado);
    conflictos = resultado.conflictos ?? [];
  }

  const ronda = jugador.estado === 'ronda2' ? 2 : 1;

  const [conteo] = await pool.query(
    `SELECT jugador_id, COUNT(*) AS votadas, SUM(tipo = 'super') AS supers
     FROM votos WHERE partida_id = ? AND ronda = ? GROUP BY jugador_id`,
    [jugador.partida_id, ronda]
  );
  const [filasTotal] = await pool.query(
    'SELECT COUNT(*) AS total FROM tarjetas WHERE partida_id = ?',
    [jugador.partida_id]
  );

  const progresoDe = (j) => {
    const fila = j && conteo.find((c) => c.jugador_id === j.id);
    return {
      votadas: fila ? Number(fila.votadas) : 0,
      superlikeUsado: fila ? Number(fila.supers) > 0 : false,
    };
  };
  const miProgreso = progresoDe(yo);
  const progresoPareja = progresoDe(otro);

  let repescadas = false;
  if (jugador.estado === 'ronda3' || jugador.estado === 'resultado') {
    repescadas = (await obtenerFinalistas(jugador.partida_id)).repescadas;
  }

  const [filasRanking] = await pool.query(
    'SELECT DISTINCT jugador_id FROM rankings WHERE partida_id = ?',
    [jugador.partida_id]
  );
  const rankingEnviado = (j) => Boolean(j && filasRanking.some((r) => r.jugador_id === j.id)); 

  return {
    codigo: jugador.codigo,
    estado: jugador.estado,
    conflictos,
    repescadas,
    plataformasAnfitrion: preferenciasAnfitrion?.plataformas ?? null,
    totalTarjetas: ronda === 2 ? (await obtenerCandidatosRonda2(jugador.partida_id)).length : filasTotal[0].total,
    yo: {
      numero: jugador.numero,
      preferenciasGuardadas: yo.preferencias !== null,
      preferencias: preferenciasYo,
      votadas: miProgreso.votadas,
      superlikeUsado: miProgreso.superlikeUsado,
      rankingEnviado: rankingEnviado(yo),
    },
    pareja: {
      unida: Boolean(otro),
      preferenciasGuardadas: Boolean(otro && otro.preferencias !== null),
      votadas: progresoPareja.votadas,
      rankingEnviado: rankingEnviado(otro),
    },
  };
}

export const ESTADOS_PREFERENCIAS = ['esperando', 'sin_coincidencia', 'sin_titulos'];

const TAMANO_POOL = 30;
const PAGINAS = 3;

export function normalizarPaginasUsadas(paginasUsadas) {
    const cantidad = Number(paginasUsadas);
    return Math.max(Number.isFinite(cantidad) ? cantidad : 0, PAGINAS);
}

export function combinarPreferencias (a,b) {
    if (a.tipo !== b.tipo) return { conflictos: ['tipo'] };

    const conflictos = [];
    const generosExcluidos = [...new Set([
      ...(a.generosExcluidos ?? []),
      ...(b.generosExcluidos ?? []),
    ])];
    const generos = a.generos
      .filter((g) => b.generos.includes(g))
      .filter((g) => !generosExcluidos.includes(g));
    const plataformasA = a.plataformas ?? [];
    const plataformasB = b.plataformas ?? [];
    const plataformas = plataformasA.length === 0
      ? [...plataformasB]
      : plataformasB.length === 0
        ? [...plataformasA]
        : plataformasA.filter((p) => plataformasB.includes(p));
    if(generos.length === 0) conflictos.push('generos');
    if (plataformasA.length > 0 && plataformasB.length > 0 && plataformas.length === 0) {
      conflictos.push('plataformas');
    }
    if (conflictos.length > 0) return { conflictos };

    return {
        filtros: {
            tipo: a.tipo,
            generos,
            generosExcluidos,
            duracionMax: Math.min(a.duracionMax, b.duracionMax),
            plataformas,
        },
    };
}

export function combinarPreferenciasPartida(anfitrion, invitado) {
    return combinarPreferencias(anfitrion, {
        ...invitado,
        plataformas: [],
    });
}

function mezclar(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }

    return copia;
}

export async function intentarIniciar(partidaId) {
    const [jugadores] = await pool.query(
        'SELECT preferencias FROM jugadores WHERE partida_id = ? ORDER BY numero',
        [partidaId]
    );
    if (jugadores.length < 2 || jugadores.some((j) => j.preferencias === null)) return;
    
    const [a, b] = jugadores.map((j) => JSON.parse(j.preferencias));
    const combinadas = combinarPreferenciasPartida(a, b);

    if (combinadas.conflictos) {
        await pool.query(
            `UPDATE partidas SET estado = 'sin_coincidencia' WHERE id = ? AND estado IN ('esperando', 'sin_coincidencia', 'sin_titulos')`,
            [partidaId]
        );
        return;
    }

    const [reclamo] = await pool.query(
        `UPDATE partidas SET estado = 'generando'
        WHERE id = ? AND estado IN ('esperando', 'sin_coincidencia', 'sin_titulos')`,
        [partidaId]
    );
    if (reclamo.affectedRows === 0) return;

    try {
        const candidatos = [];
        for (let pagina = 1; pagina <= PAGINAS; pagina++) {
            candidatos.push(...(await buscarTitulos({ ...combinadas.filtros, pagina })));
        }

        if (candidatos.length === 0) {
            await pool.query("UPDATE partidas SET estado = 'sin_titulos' WHERE id = ?", [partidaId]);
            return;
        }

        const unicos = [...new Map(candidatos.map((t) => [t.id, t])).values()];
        const elegidos = mezclar(unicos)
            .slice(0, TAMANO_POOL)
            .sort((x, y) => y.nota - x.nota );

        const filas = elegidos.map((t, i) => [
            partidaId, i + 1, t.id, t.tipo, t.titulo, t.anio, t.sinopsis, t.poster, t.nota, t.votos,
        ]);

        await pool.query('DELETE FROM tarjetas WHERE partida_id = ?', [partidaId]);
        await pool.query(
            `INSERT INTO tarjetas
            (partida_id, posicion, tmdb_id, tipo, titulo, anio, sinopsis, poster, nota, votos) VALUES ?`,
            [filas]
        );
        await pool.query(
            "UPDATE partidas SET estado = 'ronda1', filtros = ?,             paginas_usadas = ? WHERE id = ?",
            [JSON.stringify(combinadas.filtros), PAGINAS, partidaId]
        );
    } catch (error) {
        await pool.query("UPDATE partidas SET estado = 'esperando' WHERE id = ?", [partidaId]);
        throw error;
    }
}

export const VOTOS_VALIDOS = ['no', 'like', 'seen', 'super'];

const MATCHES_MINIMOS = 3;
const POSITIVOS = ['like', 'super', 'seen'];

export function esMatch(a, b) {
  if (a === 'seen' && b === 'seen') return false;
  return POSITIVOS.includes(a) && POSITIVOS.includes(b);
}

export async function obtenerTarjetasPendientes(jugador) {
  const [tarjetas] = await pool.query(
    `SELECT t.id, t.posicion, t.tipo, t.titulo, t.anio, t.sinopsis, t.poster, t.nota, t.votos
     FROM tarjetas t
     WHERE t.partida_id = ?
       AND t.id NOT IN (SELECT tarjeta_id FROM votos WHERE jugador_id = ? AND ronda = 1)
     ORDER BY t.posicion`,
    [jugador.partida_id, jugador.id]
  );
  return tarjetas;
}

export async function registrarVoto(jugador, tarjetaId, voto) {
  const [tarjetas] = await pool.query(
    'SELECT id FROM tarjetas WHERE id = ? AND partida_id = ?',
    [tarjetaId, jugador.partida_id]
  );
  if (tarjetas.length === 0) return { error: 'TARJETA_NO_EXISTE' };

  if (voto === 'super') {
    const [usados] = await pool.query(
      "SELECT COUNT(*) AS total FROM votos WHERE jugador_id = ? AND tipo = 'super'",
      [jugador.id]
    );
    if (usados[0].total > 0) return { error: 'SUPER_USADO' };
  }

  try {
    await pool.query(
      'INSERT INTO votos (partida_id, jugador_id, tarjeta_id, ronda, tipo) VALUES (?, ?, ?, 1, ?)',
      [jugador.partida_id, jugador.id, tarjetaId, voto]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return { error: 'YA_VOTADA' };
    throw error;
  }

  await pool.query(
    'UPDATE partidas SET actualizada_en = CURRENT_TIMESTAMP WHERE id = ?',
    [jugador.partida_id]
  );
  const estado = await comprobarRonda1(jugador.partida_id);
  return { ok: true, estado };
}

export async function comprobarRonda1(partidaId) {
  const [filasTotal] = await pool.query(
    'SELECT COUNT(*) AS total FROM tarjetas WHERE partida_id = ?',
    [partidaId]
  );
  const total = filasTotal[0].total;

  const [votos] = await pool.query(
    'SELECT tarjeta_id, tipo FROM votos WHERE partida_id = ? AND ronda = 1',
    [partidaId]
  );

  const nuevoEstado = estadoTrasRonda1(total, votos);

  if (nuevoEstado) {
    await pool.query(
      "UPDATE partidas SET estado = ? WHERE id = ? AND estado = 'ronda1'",
      [nuevoEstado, partidaId]
    );
  }

  const [filasEstado] = await pool.query('SELECT estado FROM partidas WHERE id = ?', [partidaId]);
  return filasEstado[0].estado;
}

export function estadoTrasRonda1(totalTarjetas, votos) {
  if (totalTarjetas === 0) return null;

  const porTarjeta = agruparVotos(votos);
  const resueltas = [...porTarjeta.values()].filter((tipos) => tipos.length >= 2).length;
  if (resueltas !== totalTarjetas) return null;

  const matches = [...porTarjeta.values()]
    .filter((tipos) => tipos.length >= 2 && esMatch(tipos[0], tipos[1]))
    .length;
  return matches >= MATCHES_MINIMOS ? 'ronda2' : 'ronda1_ampliar';
}

function agruparVotos(votos) {
  const porTarjeta = new Map();
  for (const v of votos) {
    if (!porTarjeta.has(v.tarjeta_id)) porTarjeta.set(v.tarjeta_id, []);
    porTarjeta.get(v.tarjeta_id).push(v.tipo);
  }
  return porTarjeta;
}

export function calcularFinalistas(ids, votos) {
  const porTarjeta = agruparVotos(votos);
  const ambos = [];
  const uno = [];

  for (const id of ids) {
    const tipos = porTarjeta.get(id) ?? [];
    if (tipos.length < 2) continue;
    const likes = tipos.filter((tipo) => tipo === 'like').length;
    if (likes === 2) ambos.push(id);
    else if (likes === 1) uno.push(id);
  }

  if (ambos.length > 0) return { ids: ambos, repescadas: false };
  return { ids: uno, repescadas: uno.length > 0 };
}

export function estadoTrasRonda2(finalistas) {
  if (finalistas.length >= 2) return 'ronda3';
  if (finalistas.length === 1) return 'resultado';
  return 'sin_finalistas';
}

export function calcularDesglosePuntos(numeroFinalistas, rankings, votos) {
  const posiciones = rankings.map((ranking) => ({
    jugador: Number(ranking.numero),
    posicion: Number(ranking.posicion),
    puntos: numeroFinalistas - Number(ranking.posicion) + 1,
  }));
  const puntosRanking = posiciones.reduce((suma, ranking) => suma + ranking.puntos, 0);
  const superlikes = votos.filter((voto) => voto.tipo === 'super').length;
  const vistosPor = votos
    .filter((voto) => voto.tipo === 'seen')
    .map((voto) => Number(voto.numero));
  const puntosSuperlikes = BONUS_SUPERLIKE * superlikes;
  const puntosYaVista = vistosPor.length > 0 ? -PENALIZACION_SEEN : 0;

  return {
    posiciones,
    puntosRanking,
    superlikes,
    puntosSuperlikes,
    vistosPor,
    puntosYaVista,
    puntos: puntosRanking + puntosSuperlikes + puntosYaVista,
  };
}

async function insertarTarjetas(partidaId, titulos, posicionInicial) {
  const filas = titulos.map((t, i) => [
    partidaId, posicionInicial + i, t.id, t.tipo, t.titulo, t.anio, t.sinopsis, t.poster, t.nota, t.votos,
  ]);
  await pool.query(
    `INSERT INTO tarjetas
     (partida_id, posicion, tmdb_id, tipo, titulo, anio, sinopsis, poster, nota, votos)
     VALUES ?`,
    [filas]
  );
}

export async function ampliarRonda1(partidaId) {
  const [reclamo] = await pool.query(
    "UPDATE partidas SET estado = 'generando' WHERE id = ? AND estado = 'ronda1_ampliar'",
    [partidaId]
  );
  if (reclamo.affectedRows === 0) return { error: 'NO_APLICA' };

  try {
    const [partidas] = await pool.query(
      'SELECT filtros, paginas_usadas FROM partidas WHERE id = ?',
      [partidaId]
    );
    if (partidas.length === 0) throw new Error('No se encontró la partida para ampliar.');

    let filtros = null;
    if (partidas[0].filtros) {
      try {
        filtros = JSON.parse(partidas[0].filtros);
      } catch (error) {
        console.error('Los filtros guardados de la partida no son válidos.', error);
      }
    }

    let desde = Number(partidas[0].paginas_usadas) || 0;
    const filtrosValidos = filtros
      && TIPOS_VALIDOS.includes(filtros.tipo)
      && Array.isArray(filtros.generos)
      && (filtros.generosExcluidos === undefined || Array.isArray(filtros.generosExcluidos))
      && Number.isInteger(filtros.duracionMax)
      && Array.isArray(filtros.plataformas);

    if (!filtrosValidos || desde < PAGINAS) {
      const [jugadores] = await pool.query(
        'SELECT preferencias FROM jugadores WHERE partida_id = ? ORDER BY numero',
        [partidaId]
      );
      if (jugadores.length < 2 || jugadores.some((jugador) => jugador.preferencias === null)) {
        throw new Error('No se pudieron recuperar las preferencias para ampliar la partida.');
      }

      const [a, b] = jugadores.map((jugador) => JSON.parse(jugador.preferencias));
      const combinadas = combinarPreferenciasPartida(a, b);
      if (combinadas.conflictos) {
        throw new Error('Las preferencias guardadas ya no coinciden.');
      }

      filtros = combinadas.filtros;
      desde = normalizarPaginasUsadas(desde);
      await pool.query(
        'UPDATE partidas SET filtros = ?, paginas_usadas = ? WHERE id = ?',
        [JSON.stringify(filtros), desde, partidaId]
      );
    }

    const [existentes] = await pool.query(
      'SELECT tmdb_id, posicion FROM tarjetas WHERE partida_id = ?',
      [partidaId]
    );
    const yaUsadas = new Set(existentes.map((t) => t.tmdb_id));
    const ultimaPosicion = Math.max(0, ...existentes.map((t) => t.posicion));

    const candidatos = [];
    for (let pagina = desde + 1; pagina <= desde + PAGINAS; pagina++) {
      candidatos.push(...(await buscarTitulos({ ...filtros, pagina })));
    }

    const nuevos = [...new Map(candidatos.map((t) => [t.id, t])).values()]
      .filter((t) => !yaUsadas.has(t.id));

    if (nuevos.length === 0) {
      await pool.query(
        "UPDATE partidas SET estado = 'ronda1_agotada', paginas_usadas = ? WHERE id = ?",
        [desde + PAGINAS, partidaId]
      );
      return { error: 'SIN_MAS_TITULOS' };
    }

    const elegidos = mezclar(nuevos)
      .slice(0, TAMANO_POOL)
      .sort((x, y) => y.nota - x.nota);

    await insertarTarjetas(partidaId, elegidos, ultimaPosicion + 1);
    await pool.query(
      "UPDATE partidas SET estado = 'ronda1', paginas_usadas = ? WHERE id = ?",
      [desde + PAGINAS, partidaId]
    );
    return { ok: true, nuevas: elegidos.length };
  } catch (error) {
    await pool.query("UPDATE partidas SET estado = 'ronda1_ampliar' WHERE id = ?", [partidaId]);
    throw error;
  }
}

export const VOTOS_RONDA2 = ['like', 'no'];

async function obtenerCandidatosRonda2(partidaId) {
  const [votos] = await pool.query(
    'SELECT tarjeta_id, tipo FROM votos WHERE partida_id = ? AND ronda = 1',
    [partidaId]
  );

  const ids = [];
  for (const [tarjetaId, tipos] of agruparVotos(votos)) {
    const hayMatch = tipos.length === 2 && esMatch(tipos[0], tipos[1]);
    if (hayMatch || tipos.includes('super')) ids.push(tarjetaId);
  }
  return ids;
}

export async function obtenerPendientesRonda2(jugador) {
  const ids = await obtenerCandidatosRonda2(jugador.partida_id);
  if (ids.length === 0) return [];

  const [tarjetas] = await pool.query(
    `SELECT t.id, t.tipo, t.titulo, t.anio, t.sinopsis, t.poster, t.nota, t.votos
     FROM tarjetas t
     WHERE t.id IN (?)
       AND t.id NOT IN (SELECT tarjeta_id FROM votos WHERE jugador_id = ? AND ronda = 2)
     ORDER BY t.posicion`,
    [ids, jugador.id]
  );
  return tarjetas;
}

export async function registrarVotoRonda2(jugador, tarjetaId, voto) {
  const candidatos = await obtenerCandidatosRonda2(jugador.partida_id);
  if (!candidatos.includes(tarjetaId)) return { error: 'TARJETA_NO_EXISTE' };

  try {
    await pool.query(
      'INSERT INTO votos (partida_id, jugador_id, tarjeta_id, ronda, tipo) VALUES (?, ?, ?, 2, ?)',
      [jugador.partida_id, jugador.id, tarjetaId, voto]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return { error: 'YA_VOTADA' };
    throw error;
  }

  await pool.query(
    'UPDATE partidas SET actualizada_en = CURRENT_TIMESTAMP WHERE id = ?',
    [jugador.partida_id]
  );
  const estado = await comprobarRonda2(jugador.partida_id);
  return { ok: true, estado };
}

export async function comprobarRonda2(partidaId) {
  const ids = await obtenerCandidatosRonda2(partidaId);
  const [votos] = await pool.query(
    'SELECT tarjeta_id, tipo FROM votos WHERE partida_id = ? AND ronda = 2',
    [partidaId]
  );
  const porTarjeta = agruparVotos(votos);
  const resueltas = ids.filter((id) => (porTarjeta.get(id) ?? []).length === 2).length;

  if (ids.length > 0 && resueltas === ids.length) {
    const { ids: finalistas } = await obtenerFinalistas(partidaId);
    const nuevoEstado = estadoTrasRonda2(finalistas);
    await pool.query(
      "UPDATE partidas SET estado = ? WHERE id = ? AND estado = 'ronda2'",
      [nuevoEstado, partidaId]
    );
  }

  const [filas] = await pool.query('SELECT estado FROM partidas WHERE id = ?', [partidaId]);
  return filas[0].estado;
}

export async function continuarRonda1(partidaId) {
  const candidatos = await obtenerCandidatosRonda2(partidaId);
  const nuevoEstado = candidatos.length > 0 ? 'ronda2' : 'sin_finalistas';

  const [resultado] = await pool.query(
    "UPDATE partidas SET estado = ? WHERE id = ? AND estado = 'ronda1_agotada'",
    [nuevoEstado, partidaId]
  );
  if (resultado.affectedRows === 0) return { error: 'NO_APLICA' };

  return { ok: true, estado: nuevoEstado };
}

export async function obtenerFinalistas(partidaId) {
  const ids = await obtenerCandidatosRonda2(partidaId);
  const [votos] = await pool.query(
    'SELECT tarjeta_id, tipo FROM votos WHERE partida_id = ? AND ronda = 2',
    [partidaId]
  );
  return calcularFinalistas(ids, votos);
}

const BONUS_SUPERLIKE = 2;
const PENALIZACION_SEEN = 1;

function validarRanking(orden, finalistas) {
  if (!Array.isArray(orden) || !orden.every(Number.isInteger)) {
    return 'El ranking no es válido';
  }
  if (orden.length !== finalistas.length) {
    return 'Tienes que ordenar todas las opciones';
  }
  const unicos = new Set(orden);
  if (unicos.size !== orden.length) {
    return 'Hay opciones repetidas';
  }
  if (!finalistas.every((id) => unicos.has(id))) {
    return 'El ranking incluye opciones que no son finalistas';
  }
  return null;
}

export async function obtenerTarjetasFinalistas(partidaId) {
  const { ids } = await obtenerFinalistas(partidaId);
  if (ids.length === 0) return [];

  const [tarjetas] = await pool.query(
    `SELECT id, tipo, titulo, anio, sinopsis, poster, nota, votos
     FROM tarjetas WHERE id IN (?) ORDER BY posicion`,
    [ids]
  );
  return tarjetas;
}

export async function guardarRanking(jugador, orden) {
  const { ids } = await obtenerFinalistas(jugador.partida_id);
  const problema = validarRanking(orden, ids);
  if (problema) return { error: 'RANKING_INVALIDO', mensaje: problema };

  const filas = orden.map((tarjetaId, i) => [
    jugador.partida_id, jugador.id, tarjetaId, i + 1,
  ]);

  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    await conexion.query('DELETE FROM rankings WHERE jugador_id = ?', [jugador.id]);
    await conexion.query(
      'INSERT INTO rankings (partida_id, jugador_id, tarjeta_id, posicion) VALUES ?',
      [filas]
    );
    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }

  await pool.query(
    'UPDATE partidas SET actualizada_en = CURRENT_TIMESTAMP WHERE id = ?',
    [jugador.partida_id]
  );
  const estado = await comprobarRonda3(jugador.partida_id);
  return { ok: true, estado };
}

async function comprobarRonda3(partidaId) {
  const [filas] = await pool.query(
    'SELECT COUNT(DISTINCT jugador_id) AS total FROM rankings WHERE partida_id = ?',
    [partidaId]
  );
  if (filas[0].total === 2) {
    await pool.query(
      "UPDATE partidas SET estado = 'resultado' WHERE id = ? AND estado = 'ronda3'",
      [partidaId]
    );
  }
  const [estado] = await pool.query('SELECT estado FROM partidas WHERE id = ?', [partidaId]);
  return estado[0].estado;
}

function explicarGanadora(g, n, repescadas) {
  if (n === 1) {
    return repescadas
      ? 'Era la única opción que le gustó a alguno de los dos.'
      : 'Era la única opción en la que coincidíais.';
  }
  const mitad = Math.ceil(n / 2);
  if (g.posiciones.every((p) => p === 1)) return 'Los dos la pusisteis en primer lugar.';
  if (g.posiciones.every((p) => p <= mitad)) return 'Los dos la pusisteis entre las primeras.';
  if (g.superlikes > 0) return 'Tenía un superlike y eso inclinó la balanza.';
  return 'Es la opción que mejor equilibra lo que prefiere cada uno.';
}

export async function calcularResultado(partidaId) {
  const { ids, repescadas } = await obtenerFinalistas(partidaId);
  if (ids.length === 0) return null;
  const n = ids.length;

  const [tarjetas] = await pool.query(
    `SELECT id, tmdb_id, posicion, tipo, titulo, anio, sinopsis, poster, nota, votos
     FROM tarjetas WHERE id IN (?)`,
    [ids]
  );
  const [votosR1] = await pool.query(
    `SELECT v.tarjeta_id, v.tipo, j.numero
     FROM votos v
     JOIN jugadores j ON j.id = v.jugador_id
     WHERE v.partida_id = ? AND v.ronda = 1 AND v.tarjeta_id IN (?)`,
    [partidaId, ids]
  );
  const [rankings] = await pool.query(
    `SELECT r.tarjeta_id, r.posicion, j.numero
     FROM rankings r
     JOIN jugadores j ON j.id = r.jugador_id
     WHERE r.partida_id = ?`,
    [partidaId]
  );

  const puntuadas = tarjetas.map((t) => {
    const desglose = calcularDesglosePuntos(
      n,
      rankings.filter((ranking) => ranking.tarjeta_id === t.id),
      votosR1.filter((voto) => voto.tarjeta_id === t.id)
    );
    const posiciones = desglose.posiciones.map((ranking) => ranking.posicion);
    const disparidad = posiciones.length > 1
      ? Math.max(...posiciones) - Math.min(...posiciones)
      : 0;

    return {
      ...t,
      nota: Number(t.nota),
      posiciones,
      superlikes: desglose.superlikes,
      puntos: desglose.puntos,
      disparidad,
      desglose,
    };
  });

  puntuadas.sort((a, b) =>
    b.puntos - a.puntos ||
    a.disparidad - b.disparidad ||
    b.nota - a.nota ||
    a.posicion - b.posicion
  );

  const forma = (t) => ({
    id: t.id,
    tmdbId: t.tmdb_id,
    tipo: t.tipo,
    titulo: t.titulo,
    anio: t.anio,
    sinopsis: t.sinopsis,
    poster: t.poster,
    nota: t.nota,
    puntos: t.puntos,
    desglose: t.desglose,
  });

  return {
    repescadas,
    motivo: explicarGanadora(puntuadas[0], n, repescadas),
    ganadora: forma(puntuadas[0]),
    ranking: puntuadas.map(forma),
  };
}