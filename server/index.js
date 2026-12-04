import express from "express";
import { tmdbGet } from "./tmdb.js";
import { pool } from "./db.js";
import { 
    crearPartida, 
    unirsePartida,
    guardarPreferencias,
    obtenerEstado,
    validarPreferencias,
    intentarIniciar,
    ESTADOS_PREFERENCIAS,
    obtenerTarjetasPendientes,
    registrarVoto,
    VOTOS_VALIDOS,
    ampliarRonda1,
    obtenerPendientesRonda2,
    registrarVotoRonda2,
    VOTOS_RONDA2,
    continuarRonda1,
    obtenerTarjetasFinalistas,
    guardarRanking,
    calcularResultado,
} from "./partidas.js";
import { autenticar } from './auth.js';
import { buscarTitulos } from "./catalogo.js";
import { programarLimpieza } from "./limpieza.js";
import { filtrarProveedoresPorRegion, ordenarProveedoresPorRegion } from './plataformas.js';

const app = express();
const origenesPermitidos = new Set(
    (process.env.CLIENT_ORIGINS ?? '')
        .split(',')
        .map((origen) => origen.trim())
        .filter(Boolean)
);

app.use((req, res, next) => {
    const origen = req.get('Origin');
    if (!origen || origenesPermitidos.size === 0) return next();
    if (!origenesPermitidos.has(origen)) {
        return res.status(403).json({ error: 'Origen no autorizado' });
    }

    res.setHeader('Access-Control-Allow-Origin', origen);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

app.use(express.json());
const PORT = Number(process.env.PORT) || 3000;

app.get('/api/salud', (req, res) => {
    res.json({ok: true});
});

app.get('/api/generos', async (req, res) => {
    const tipo = req.query.tipo === 'tv' ? 'tv' : 'movie';
    try {
        const datos = await tmdbGet(`/genre/${tipo}/list`);
        res.json(datos.genres);
    } catch (error) {
        console.error(error);
        res.status(500).json({error: "No se pudieron obtener los géneros"});
    }
});

app.get('/api/plataformas', async (req, res) => {
    const tipo = req.query.tipo === 'tv' ? 'tv' : 'movie';
    try {
        const datos = await tmdbGet(`/watch/providers/${tipo}`, {
            watch_region: 'ES',
            language: 'es-ES',
        });
        let proveedores = datos.results;
        if (proveedores.length === 0) {
            const datosGlobales = await tmdbGet(`/watch/providers/${tipo}`, {
                language: 'es-ES',
            });
            proveedores = filtrarProveedoresPorRegion(datosGlobales.results, 'ES');
            console.warn('[TMDB] Fallback de proveedores por prioridad regional', {
                tipo,
                region: 'ES',
                regionales: datos.results.length,
                globales: datosGlobales.results.length,
                filtradas: proveedores.length,
                commit: process.env.RAILWAY_GIT_COMMIT_SHA ?? null,
            });
        }
        proveedores = ordenarProveedoresPorRegion(proveedores, 'ES');
        const plataformas = proveedores.map((p) => ({
            id: p.provider_id,
            nombre: p.provider_name,
        }));
        res.json(plataformas);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudieron obtener las plataformas'});
    }
});

app.get('/api/titulos', async (req, res) => {
    const tipo = req.query.tipo === 'tv' ? 'tv' : 'movie';
    const { generos, generosExcluidos, duracionMax, plataformas, pagina } = req.query;

    try {
        const titulos = await buscarTitulos({
            tipo,
            generos: generos?.split(','),
            generosExcluidos: generosExcluidos?.split(','),
            duracionMax,
            plataformas: plataformas?.split(','),
            pagina: pagina || 1,
        });
        res.json(titulos);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudieron obtener los títulos'});
    }
});

app.post('/api/partidas', async (req, res) => {
    try {
        const partida = await crearPartida();
        res.status(201).json(partida);
    } catch (error) {
        res.status(500).json({ error: 'No se pudo crear la partida' });
    }
});

app.post('/api/partidas/:codigo/unirse', async (req, res) => {
    try {
        const resultado = await unirsePartida(req.params.codigo);
        if(resultado.error === 'NO_EXISTE') {
            return res.status(404).json ({ error: 'No existe ninguna partida con ese código'});
        }
        if (resultado.error === 'LLENA') {
            return res.status(409).json({ error: 'La partida ya tiene dos jugadores' });
        }
        res.json(resultado);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudo unir a la partida' });
    }
})

app.put('/api/partidas/:codigo/preferencias', autenticar, async (req, res) => {
  if (!ESTADOS_PREFERENCIAS.includes(req.jugador.estado)) {
    return res.status(409).json({ error: 'La partida ya ha empezado' });
  }

  const problema = validarPreferencias(req.body, req.jugador.numero);
  if (problema) {
    return res.status(400).json({ error: problema });
  }

  try {
    const { tipo, generos, generosExcluidos, duracionMax, plataformas } = req.body;
    await guardarPreferencias(req.jugador, {
      tipo,
      generos,
      generosExcluidos,
      duracionMax,
      plataformas,
    });
    await intentarIniciar(req.jugador.partida_id);
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No se pudieron guardar las preferencias' });
  }
});

app.get('/api/partidas/:codigo/estado', autenticar, async (req, res) => {
    try {
        res.json(await obtenerEstado(req.jugador));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se puedo obtener el estado' });
    }
});

app.get('/api/partidas/:codigo/tarjetas', autenticar, async (req, res) => {
    const { estado } = req.jugador;
    if (estado !== 'ronda1' && estado !== 'ronda2') {
        return res.status(409).json({ error: 'No hay tarjetas que votar ahora' });
    }

    try {
        const tarjetas = estado === 'ronda1'
            ? await obtenerTarjetasPendientes(req.jugador)
            : await obtenerPendientesRonda2(req.jugador);
        res.json(tarjetas);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudieron obtener las tarjetas' });
    }
});

app.post('/api/partidas/:codigo/votos', autenticar, async (req, res) => {
    const { estado } = req.jugador;
    if (estado !== 'ronda1' && estado !== 'ronda2') {
        return res.status(409).json({ error: 'No hay ninguna ronda de votación en marcha' });
    }

    const { tarjetaId, voto } = req.body ?? {};
    const validos = estado === 'ronda1' ? VOTOS_VALIDOS : VOTOS_RONDA2;
    if (!Number.isInteger(tarjetaId) || !validos.includes(voto)) {
        return res.status(400).json({ error: 'Voto no válido' });
    }

    try {
        const resultado = estado === 'ronda1'
            ? await registrarVoto(req.jugador, tarjetaId, voto)
            : await registrarVotoRonda2(req.jugador, tarjetaId, voto);

        if (resultado.error === 'TARJETA_NO_EXISTE') {
            return res.status(404).json({ error: 'Esa tarjeta no se puede votar ahora' });
        }
        if (resultado.error === 'YA_VOTADA') {
            return res.status(409).json({ error: 'Ya has votado esta tarjeta' });
        }
        if (resultado.error === 'SUPER_USADO') {
            return res.status(409).json({ error: 'Ya has usado tu superlike' });
        }
        res.json(resultado);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudo guardar el voto' });
    }
});

app.post('/api/partidas/:codigo/ampliar', autenticar, async (req, res) => {
    if (req.jugador.estado !== 'ronda1_ampliar') {
        return res.status(409).json({ error: 'Ahora no se pueden generar más opciones' });
    }

    try {
        const resultado = await ampliarRonda1(req.jugador.partida_id);
        if (resultado.error === 'NO_APLICA') {
            return res.status(409).json({ error: 'Ahora no se pueden generar más opciones' });
        }
        if (resultado.error === 'SIN_MAS_TITULOS') {
            return res.status(409).json({ error: 'No quedan más títulos con vuestros filtros' });
        }
        res.json(resultado);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudieron generar más opciones' });
    }
});

app.post('/api/partidas/:codigo/continuar', autenticar, async (req, res) => {
    if (req.jugador.estado !== 'ronda1_agotada') {
        return res.status(409).json({ error: 'Ahora no se puede continuar' });
    }

    try {
        const resultado = await continuarRonda1(req.jugador.partida_id);
        if (resultado.error === 'NO_APLICA') {
            return res.status(409).json({ error: 'Ahora no se puede continuar' });
        }
        res.json(resultado);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudo continuar' });
    }
});

app.get('/api/partidas/:codigo/finalistas', autenticar, async (req, res) => {
    if (req.jugador.estado !== 'ronda3') {
        return res.status(409).json({ error: 'Ahora no hay finalistas que ordenar' });
    }

    try {
        res.json(await obtenerTarjetasFinalistas(req.jugador.partida_id));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudieron obtener las finalistas' });
    }
});

app.put('/api/partidas/:codigo/ranking', autenticar, async (req, res) => {
    if (req.jugador.estado !== 'ronda3') {
        return res.status(409).json({ error: 'Ahora no se puede enviar el ranking' });
    }

    try {
        const resultado = await guardarRanking(req.jugador, req.body?.orden);
        if (resultado.error === 'RANKING_INVALIDO') {
            return res.status(400).json({ error: resultado.mensaje });
        }
        res.json(resultado);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudo guardar el ranking' });
    }
});

app.get('/api/partidas/:codigo/resultado', autenticar, async (req, res) => {
    if (req.jugador.estado !== 'resultado') {
        return res.status(409).json({ error: 'El resultado todavía no está listo' });
    }

    try {
        res.json(await calcularResultado(req.jugador.partida_id));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'No se pudo calcular el resultado' });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor escuchando en el puerto ${PORT}`);
    programarLimpieza();
});
