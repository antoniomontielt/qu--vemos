import { api } from '../api.js';
import {
  borrarBorradorRanking,
  guardarBorradorRanking,
  obtenerBorradorRanking,
  obtenerSesion,
} from '../sesion.js';

export function pantallaRanking(contenedor, _estado, alCambiar) {
  contenedor.innerHTML = `
    <main class="ranking-pantalla">
      <h1>Ordenad las opciones</h1>
      <p class="detalle ayuda-ranking">
        El puesto 1 es vuestra primera opción. Usad Subir y Bajar para ordenar; el borrador se guarda en este navegador.
      </p>
      <ol class="opciones-ranking"></ol>
      <p class="estado-envio" role="status" aria-live="polite" hidden></p>
      <p id="error" role="alert" hidden></p>
      <button class="enviar-ranking" type="button" disabled>Guardar ranking</button>
      <button class="reintentar" type="button" hidden>Volver a intentar</button>
    </main>
  `;

  const lista = contenedor.querySelector('.opciones-ranking');
  const error = contenedor.querySelector('#error');
  const enviar = contenedor.querySelector('.enviar-ranking');
  const reintentar = contenedor.querySelector('.reintentar');
  const estadoEnvio = contenedor.querySelector('.estado-envio');
  const sesion = obtenerSesion();
  let opciones = [];

  function mostrarError(mensaje) {
    error.textContent = mensaje;
    error.hidden = false;
  }

  function mover(indice, desplazamiento) {
    const destino = indice + desplazamiento;
    [opciones[indice], opciones[destino]] = [opciones[destino], opciones[indice]];
    const errorGuardado = guardarBorradorRanking(
      sesion.codigo,
      opciones.map((opcion) => opcion.id)
    );
    if (errorGuardado) {
      mostrarError(`No se pudo guardar el borrador en este navegador: ${errorGuardado.message}`);
    } else {
      error.hidden = true;
    }
    dibujarOpciones();
  }

  function dibujarOpciones() {
    lista.replaceChildren(...opciones.map((opcion, indice) => {
      const elemento = document.createElement('li');
      elemento.className = 'opcion-ranking';

      const posicion = document.createElement('strong');
      posicion.className = 'posicion-ranking';
      posicion.textContent = indice === 0 ? '1 · Favorita' : `${indice + 1}.`;
      posicion.setAttribute('aria-label', indice === 0 ? 'Puesto 1, favorita' : `Puesto ${indice + 1}`);

      const poster = document.createElement('img');
      poster.className = 'ranking-poster';
      poster.alt = '';
      poster.hidden = !opcion.poster;
      if (opcion.poster) {
        poster.src = opcion.poster;
        poster.alt = `Cartel de ${opcion.titulo}`;
        poster.addEventListener('error', () => {
          poster.hidden = true;
        });
      }

      const info = document.createElement('div');
      info.className = 'ranking-info';
      const titulo = document.createElement('h2');
      titulo.textContent = opcion.titulo;
      const meta = document.createElement('p');
      meta.textContent = [
        opcion.tipo === 'tv' ? 'Serie' : 'Película',
        opcion.anio,
        opcion.nota == null ? null : `★ ${Number(opcion.nota).toFixed(1)}`,
      ].filter(Boolean).join(' · ');
      info.append(titulo, meta);

      const controles = document.createElement('div');
      controles.className = 'controles-ranking';
      const subir = document.createElement('button');
      subir.type = 'button';
      subir.textContent = 'Subir';
      subir.disabled = indice === 0;
      subir.setAttribute('aria-label', `Subir ${opcion.titulo}`);
      subir.addEventListener('click', () => mover(indice, -1));

      const bajar = document.createElement('button');
      bajar.type = 'button';
      bajar.textContent = 'Bajar';
      bajar.disabled = indice === opciones.length - 1;
      bajar.setAttribute('aria-label', `Bajar ${opcion.titulo}`);
      bajar.addEventListener('click', () => mover(indice, 1));
      controles.append(subir, bajar);

      elemento.append(posicion, poster, info, controles);
      return elemento;
    }));
    enviar.disabled = opciones.length === 0;
  }

  async function cargarFinalistas() {
    error.hidden = true;
    reintentar.hidden = true;
    enviar.disabled = true;

    try {
      opciones = await api.finalistas();
      if (opciones.length === 0) {
        throw new Error('No hay opciones finalistas para ordenar.');
      }

      const borrador = obtenerBorradorRanking(sesion.codigo);
      if (borrador.orden) {
        const ids = new Set(opciones.map((opcion) => opcion.id));
        const idsBorrador = new Set(borrador.orden);
        const esOrdenValido = borrador.orden.length === opciones.length
          && idsBorrador.size === opciones.length
          && borrador.orden.every((id) => ids.has(id));

        if (esOrdenValido) {
          const porId = new Map(opciones.map((opcion) => [opcion.id, opcion]));
          opciones = borrador.orden.map((id) => porId.get(id));
        } else {
          const errorBorrado = borrarBorradorRanking(sesion.codigo);
          mostrarError(errorBorrado
            ? `El borrador guardado no coincide con las finalistas actuales y no se pudo borrar: ${errorBorrado.message}`
            : 'El borrador guardado no coincide con las finalistas actuales; se cargó el orden inicial.');
        }
      } else if (borrador.error) {
        mostrarError(`No se pudo recuperar el borrador guardado: ${borrador.error.message}`);
      }

      dibujarOpciones();
    } catch (e) {
      if (e.estado === 409) {
        alCambiar();
        return;
      }
      mostrarError(e.message);
      reintentar.hidden = false;
    }
  }

  enviar.addEventListener('click', async () => {
    error.hidden = true;
    enviar.disabled = true;
    enviar.textContent = 'Guardando ranking…';
    estadoEnvio.textContent = 'Enviando vuestro orden…';
    estadoEnvio.hidden = false;
    try {
      await api.enviarRanking(opciones.map((opcion) => opcion.id));
      const errorBorrado = borrarBorradorRanking(sesion.codigo);
      if (errorBorrado) {
        console.error('No se pudo borrar el borrador del ranking enviado.', errorBorrado);
      }
      alCambiar();
    } catch (e) {
      if (e.estado === 409) {
        alCambiar();
        return;
      }
      estadoEnvio.hidden = true;
      enviar.textContent = 'Guardar ranking';
      mostrarError(e.message);
      enviar.disabled = false;
    }
  });

  reintentar.addEventListener('click', cargarFinalistas);
  cargarFinalistas();
}
