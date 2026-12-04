import './style.css';
import { api } from './api.js';
import { obtenerSesion, borrarSesion } from './sesion.js';
import { pantallaInicio } from './pantallas/inicio.js';
import { pantallaPreferencias } from './pantallas/preferencias.js';
import {
  pantallaEspera,
  pantallaPendiente,
  pantallaSinFinalistas,
  pantallaSiguienteRonda,
} from './pantallas/espera.js';
import { pantallaVotacion } from './pantallas/votacion.js';
import { pantallaResultado } from './pantallas/resultado.js';
import { pantallaRanking } from './pantallas/ranking.js';
import { pantallaAmpliar } from './pantallas/ampliar.js';

const app = document.querySelector('#app');
const INTERVALO_SONDEO = 3000;
const ETAPAS = ['Preferencias', 'Ronda 1', 'Ronda 2', 'Ranking', 'Resultado'];

let temporizador = null;
let version = 0;
let estadoMostrado = null;
const etapasIniciadas = new Set();
const esperandoPareja = new Set();

function claveMarca(codigo, tipo, ronda) {
  return `cine-en-pareja:${tipo}:${codigo}:${ronda}`;
}

function tieneMarca(marcas, codigo, tipo, ronda) {
  const clave = claveMarca(codigo, tipo, ronda);
  if (marcas.has(clave)) return true;
  try {
    const marcada = sessionStorage.getItem(clave) === '1';
    if (marcada) marcas.add(clave);
    return marcada;
  } catch (error) {
    console.error(`No se pudo consultar la marca "${tipo}" de la partida.`, error);
    return false;
  }
}

function guardarMarca(marcas, codigo, tipo, ronda) {
  const clave = claveMarca(codigo, tipo, ronda);
  marcas.add(clave);
  try {
    sessionStorage.setItem(clave, '1');
  } catch (error) {
    console.error(`No se pudo guardar la marca "${tipo}" de la partida.`, error);
  }
}

function borrarMarca(marcas, codigo, tipo, ronda) {
  const clave = claveMarca(codigo, tipo, ronda);
  marcas.delete(clave);
  try {
    sessionStorage.removeItem(clave);
  } catch (error) {
    console.error(`No se pudo borrar la marca "${tipo}" de la partida.`, error);
  }
}

function mostrarEtapas(estado) {
  const indices = {
    esperando: 0,
    generando: 0,
    sin_coincidencia: 0,
    sin_titulos: 0,
    ronda1: 1,
    ronda1_ampliar: 1,
    ronda1_agotada: 1,
    ronda2: 2,
    sin_finalistas: 2,
    ronda3: 3,
    resultado: 4,
  };
  const actual = indices[estado.estado];
  if (actual === undefined) return;

  const navegacion = document.createElement('nav');
  navegacion.className = 'progreso-etapas';
  navegacion.setAttribute('aria-label', 'Progreso de la partida');

  const lista = document.createElement('ol');
  lista.replaceChildren(...ETAPAS.map((nombre, indice) => {
    const elemento = document.createElement('li');
    elemento.className = indice < actual ? 'completada' : indice === actual ? 'actual' : '';

    const numero = document.createElement('span');
    numero.className = 'numero-etapa';
    numero.textContent = String(indice + 1);

    const texto = document.createElement('span');
    texto.textContent = nombre;
    elemento.append(numero, texto);
    if (indice === actual) elemento.setAttribute('aria-current', 'step');
    return elemento;
  }));
  navegacion.append(lista);
  app.prepend(navegacion);
}

function elegirPantalla(estado) {
  const nombre = estado.estado;
  const iniciada = (ronda) => tieneMarca(etapasIniciadas, estado.codigo, 'etapa-iniciada', ronda);
  const esperando = (ronda) => tieneMarca(esperandoPareja, estado.codigo, 'esperando-pareja', ronda);
  const marcarEtapa = (ronda) => guardarMarca(etapasIniciadas, estado.codigo, 'etapa-iniciada', ronda);
  const marcarEspera = (ronda) => guardarMarca(esperandoPareja, estado.codigo, 'esperando-pareja', ronda);
  const borrarEspera = (ronda) => borrarMarca(esperandoPareja, estado.codigo, 'esperando-pareja', ronda);

  if (nombre === 'sin_coincidencia' || nombre === 'sin_titulos') {
    return { dibujar: pantallaPreferencias, sondear: true };
  }
  if (nombre === 'sin_finalistas') {
    return { dibujar: pantallaSinFinalistas, sondear: false };
  }
  if (nombre === 'ronda1_ampliar' || nombre === 'ronda1_agotada') {
    return { dibujar: pantallaAmpliar, sondear: true };
  }
  if (nombre === 'esperando') {
    return estado.yo.preferenciasGuardadas
      ? { dibujar: pantallaEspera, sondear: true }
      : { dibujar: pantallaPreferencias, sondear: false };
  }
  if (nombre === 'generando') {
    return { dibujar: pantallaEspera, sondear: true };
  }

  if (nombre === 'ronda1') {
    if (estado.yo.votadas < estado.totalTarjetas) {
      return { dibujar: pantallaVotacion, sondear: false };
    }

    marcarEspera('ronda1');
    return { dibujar: pantallaEspera, sondear: true };
  }
  if (nombre === 'ronda2') {
    if (!iniciada('ronda2')) {
      const detalle = esperando('ronda1')
        ? 'Tu pareja ya ha terminado de votar. Ahora podéis empezar la ronda 2.'
        : 'Habéis terminado la ronda 1. Empezad la ronda 2 cuando queráis.';
      return {
        dibujar: (contenedor) => pantallaSiguienteRonda(
          contenedor,
          detalle,
          'Empezar ronda 2',
          () => {
            marcarEtapa('ronda2');
            borrarEspera('ronda1');
            pintar();
          }
        ),
        sondear: false,
      };
    }

    if (estado.yo.votadas < estado.totalTarjetas) {
      return { dibujar: pantallaVotacion, sondear: false };
    }

    marcarEspera('ronda2');
    return { dibujar: pantallaEspera, sondear: true };
  }
  if (nombre === 'ronda3') {
    if (estado.yo.rankingEnviado) {
      return { dibujar: pantallaEspera, sondear: true };
    }
    if (!iniciada('ronda3')) {
      const detalle = esperando('ronda2')
        ? 'Tu pareja ya ha terminado la votación. Ahora podéis ordenar vuestras opciones.'
        : 'Habéis terminado la ronda 2. Ahora podéis ordenar las opciones que os han gustado.';
      return {
        dibujar: (contenedor) => pantallaSiguienteRonda(
          contenedor,
          detalle,
          'Empezar ranking',
          () => {
            marcarEtapa('ronda3');
            borrarEspera('ronda2');
            pintar();
          }
        ),
        sondear: false,
      };
    }
    return { dibujar: pantallaRanking, sondear: false };
  }
  if (nombre === 'resultado') {
    return { dibujar: pantallaResultado, sondear: false };
  }

  return { dibujar: pantallaPendiente, sondear: false };
}

async function pintar(soloComprobarCambio = false) {
  clearTimeout(temporizador);
  const miVersion = ++version;

  if (!obtenerSesion()) {
    estadoMostrado = null;
    pantallaInicio(app, pintar);
    return;
  }

  try {
    const estado = await api.estado();
    if (miVersion !== version) return;

    if (soloComprobarCambio
      && estado.estado === estadoMostrado
      && ['sin_coincidencia', 'sin_titulos'].includes(estado.estado)) {
      temporizador = setTimeout(() => pintar(true), INTERVALO_SONDEO);
      return;
    }

    const { dibujar, sondear } = elegirPantalla(estado);
    dibujar(app, estado, pintar);
    mostrarEtapas(estado);
    estadoMostrado = estado.estado;
    if (sondear) {
      const soloComprobarCambio = ['sin_coincidencia', 'sin_titulos'].includes(estado.estado);
      temporizador = setTimeout(() => pintar(soloComprobarCambio), INTERVALO_SONDEO);
    }
  } catch (error) {
    if (miVersion !== version) return;

    if (error.estado === 401) {
      borrarSesion();
      pintar();
      return;
    }
    app.textContent = error.estado
      ? `Error del servido: ${error.message}. Reintentando...`
      : 'No se puede conectar con el servidor. Reintentando...'
    temporizador = setTimeout(pintar, 5000);
  }
}

pintar();