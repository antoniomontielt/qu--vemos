import { api } from '../api.js';
import {
  consumirAvisoAmpliacion,
  consultarTutorialVotacion,
  marcarTutorialVotacionVisto,
  obtenerSesion,
} from '../sesion.js';

const tutorialVistoEnEstaSesion = new Set();

const ACCIONES = {
  ronda1: [
    { voto: 'no', texto: 'No' },
    { voto: 'seen', texto: 'Ya vista' },
    { voto: 'like', texto: 'Me gusta' },
    { voto: 'super', texto: 'Superlike' },
  ],
  ronda2: [
    { voto: 'no', texto: 'No' },
    { voto: 'like', texto: 'Me gusta' },
  ],
};

export async function pantallaVotacion(contenedor, estado, alCambiar) {
  const ronda = estado.estado;
  const numeroRonda = ronda === 'ronda2' ? 2 : 1;

  contenedor.innerHTML = `
    <main class="pantalla-votacion">
      <div class="encabezado-votacion">
        <p class="progreso" aria-live="polite">Cargando…</p>
        <button class="ver-tutorial" type="button" hidden>Ver cómo funciona</button>
      </div>
      <article class="tarjeta">
        <div class="indicadores-gesto" aria-hidden="true">
          <span class="sello-no">NO</span>
          <span class="sello-like">ME GUSTA</span>
        </div>
        <img class="poster" alt="" hidden />
        <div class="info">
          <h2 class="titulo"></h2>
          <p class="meta"></p>
          <p class="sinopsis"></p>
          <button class="ver-sinopsis" type="button" hidden>Leer sinopsis completa</button>
        </div>
      </article>
      <div class="acciones"></div>
      <p class="estado-voto" role="status" aria-live="polite" hidden></p>
      <p id="error" role="alert" hidden></p>
    </main>
    <dialog class="dialog-sinopsis" aria-labelledby="titulo-dialogo-sinopsis">
      <form method="dialog" class="cerrar-sinopsis-form">
        <button class="cerrar-sinopsis" type="submit">Cerrar</button>
      </form>
      <h2 id="titulo-dialogo-sinopsis"></h2>
      <p class="texto-sinopsis-completa"></p>
    </dialog>
    <div class="tutorial-overlay" hidden>
      <section class="tutorial-votacion" role="dialog" aria-modal="true" aria-labelledby="tutorial-titulo" aria-describedby="tutorial-descripcion">
        <button class="tutorial-saltar" type="button">Saltar</button>
        <p class="tutorial-paso"></p>
        <h2 id="tutorial-titulo" tabindex="-1"></h2>
        <div class="tutorial-demo">
          <div class="tutorial-tarjeta">
            <span class="tutorial-sello-no">NO</span>
            <span class="tutorial-sello-like">ME GUSTA</span>
            <span class="tutorial-titulo-ejemplo">Título de ejemplo</span>
          </div>
          <div class="tutorial-ejemplo-boton" hidden></div>
        </div>
        <p id="tutorial-descripcion"></p>
        <button class="tutorial-siguiente" type="button">Siguiente</button>
      </section>
    </div>
  `;

  const progreso = contenedor.querySelector('.progreso');
  const poster = contenedor.querySelector('.poster');
  poster.draggable = false;
  const titulo = contenedor.querySelector('.titulo');
  const meta = contenedor.querySelector('.meta');
  const sinopsis = contenedor.querySelector('.sinopsis');
  const botonSinopsis = contenedor.querySelector('.ver-sinopsis');
  const dialogoSinopsis = contenedor.querySelector('.dialog-sinopsis');
  const tituloDialogoSinopsis = contenedor.querySelector('#titulo-dialogo-sinopsis');
  const textoSinopsisCompleta = contenedor.querySelector('.texto-sinopsis-completa');
  const acciones = contenedor.querySelector('.acciones');
  const estadoVoto = contenedor.querySelector('.estado-voto');
  const error = contenedor.querySelector('#error');
  const pantalla = contenedor.querySelector('.pantalla-votacion');
  const botonTutorial = contenedor.querySelector('.ver-tutorial');
  const tutorial = contenedor.querySelector('.tutorial-overlay');
  const tituloTutorial = contenedor.querySelector('#tutorial-titulo');
  const pasoTutorial = contenedor.querySelector('.tutorial-paso');
  const descripcionTutorial = contenedor.querySelector('#tutorial-descripcion');
  const tarjetaTutorial = contenedor.querySelector('.tutorial-tarjeta');
  const ejemploBotonTutorial = contenedor.querySelector('.tutorial-ejemplo-boton');
  const botonSiguienteTutorial = contenedor.querySelector('.tutorial-siguiente');
  const botonSaltarTutorial = contenedor.querySelector('.tutorial-saltar');
  const codigoPartida = obtenerSesion().codigo;
  const pasosTutorial = [
    {
      titulo: 'Desliza a la izquierda',
      descripcion: 'Aparta la tarjeta a la izquierda para decir «No». En escritorio también puedes usar el botón «No».',
      gesto: 'izquierda',
    },
    {
      titulo: 'Desliza a la derecha',
      descripcion: 'Desliza a la derecha para decir «Me gusta». En escritorio también puedes usar ese botón.',
      gesto: 'derecha',
    },
    {
      titulo: 'Ya vista',
      descripcion: 'Marca una opción que ya habéis visto. Cuenta como interés si hay coincidencia y resta un punto si llega al resultado.',
      boton: 'Ya vista',
      icono: 'ojo',
    },
    {
      titulo: 'Superlike',
      descripcion: 'Resérvalo para una favorita: pasa a la ronda 2 aunque tu pareja vote «No» y suma dos puntos si gana. Solo tienes uno.',
      boton: 'Superlike',
      icono: 'corazon',
    },
  ];
  let indiceTutorial = 0;
  let tutorialIniciado = false;
  const estadoTutorial = consultarTutorialVotacion(codigoPartida);
  if (estadoTutorial.error) {
    console.error('No se pudo consultar si ya se vio el tutorial de votación.', estadoTutorial.error);
  }
  const tutorialDebeMostrarse = ronda === 'ronda1'
    && !estadoTutorial.visto
    && !tutorialVistoEnEstaSesion.has(codigoPartida);
  botonTutorial.hidden = ronda !== 'ronda1';

  function cerrarTutorial() {
    if (!tutorialIniciado) return;
    tutorialIniciado = false;
    tutorial.hidden = true;
    pantalla.inert = false;
    const navegacionEtapas = contenedor.parentElement.querySelector('.progreso-etapas');
    if (navegacionEtapas) navegacionEtapas.inert = false;
    tutorialVistoEnEstaSesion.add(codigoPartida);
    const errorGuardado = marcarTutorialVotacionVisto(codigoPartida);
    if (errorGuardado) {
      console.error('No se pudo guardar que el tutorial de votación ya se vio.', errorGuardado);
    }
    botonTutorial.focus();
  }

  function mostrarPasoTutorial() {
    const paso = pasosTutorial[indiceTutorial];
    pasoTutorial.textContent = `Paso ${indiceTutorial + 1} de ${pasosTutorial.length}`;
    tituloTutorial.textContent = paso.titulo;
    descripcionTutorial.textContent = paso.descripcion;
    tarjetaTutorial.hidden = Boolean(paso.boton);
    ejemploBotonTutorial.hidden = !paso.boton;
    tarjetaTutorial.classList.remove('mover-izquierda', 'mover-derecha');
    if (paso.gesto) {
      void tarjetaTutorial.offsetWidth;
      tarjetaTutorial.classList.add(`mover-${paso.gesto}`);
    } else {
      const icono = paso.icono === 'ojo' ? '👁' : '♥';
      ejemploBotonTutorial.innerHTML = `<span aria-hidden="true">${icono}</span><strong></strong>`;
      ejemploBotonTutorial.querySelector('strong').textContent = paso.boton;
      ejemploBotonTutorial.classList.toggle('superlike', paso.icono === 'corazon');
    }
    botonSiguienteTutorial.textContent = indiceTutorial === pasosTutorial.length - 1
      ? 'Empezar a votar'
      : 'Siguiente';
    tituloTutorial.focus();
  }

  function iniciarTutorial() {
    indiceTutorial = 0;
    tutorialIniciado = true;
    tutorial.hidden = false;
    pantalla.inert = true;
    const navegacionEtapas = contenedor.parentElement.querySelector('.progreso-etapas');
    if (navegacionEtapas) navegacionEtapas.inert = true;
    mostrarPasoTutorial();
  }

  botonTutorial.addEventListener('click', iniciarTutorial);
  botonSaltarTutorial.addEventListener('click', cerrarTutorial);
  botonSiguienteTutorial.addEventListener('click', () => {
    if (indiceTutorial === pasosTutorial.length - 1) {
      cerrarTutorial();
      return;
    }
    indiceTutorial++;
    mostrarPasoTutorial();
  });
  tutorial.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') {
      cerrarTutorial();
      return;
    }
    if (evento.key !== 'Tab') return;

    const botonesTutorial = [...tutorial.querySelectorAll('button:not([disabled])')];
    const primero = botonesTutorial[0];
    const ultimo = botonesTutorial[botonesTutorial.length - 1];
    if (evento.shiftKey && document.activeElement === primero) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primero.focus();
    }
  });

  let pendientes = [];
  let votadas = estado.yo.votadas;
  let superUsado = estado.yo.superlikeUsado;
  let gesto = null;
  let votoEnCurso = false;
  const elementoTarjeta = contenedor.querySelector('.tarjeta');
  botonSinopsis.addEventListener('click', () => {
    tituloDialogoSinopsis.textContent = titulo.textContent;
    textoSinopsisCompleta.textContent = sinopsis.textContent;
    dialogoSinopsis.showModal();
  });
  const avisoAmpliacion = consumirAvisoAmpliacion(obtenerSesion().codigo);
  if (avisoAmpliacion.nuevas !== null) {
    estadoVoto.textContent = `Se han añadido ${avisoAmpliacion.nuevas} opciones nuevas.`;
    estadoVoto.hidden = false;
  } else if (avisoAmpliacion.error) {
    console.error('No se pudo recuperar el aviso de títulos añadidos.', avisoAmpliacion.error);
  }

  const botones = ACCIONES[ronda].map(({ voto, texto }) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.dataset.voto = voto;
    if (voto === 'no' || voto === 'like') {
      boton.className = 'accion-gestual';
      boton.textContent = texto;
    } else if (voto === 'seen') {
      boton.className = 'accion-ya-vista';
      const ojo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ojo.setAttribute('viewBox', '0 0 24 24');
      ojo.setAttribute('aria-hidden', 'true');
      ojo.classList.add('icono-ojo');
      const contorno = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      contorno.setAttribute('d', 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z');
      const pupila = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      pupila.setAttribute('cx', '12');
      pupila.setAttribute('cy', '12');
      pupila.setAttribute('r', '3');
      ojo.append(contorno, pupila);
      const etiqueta = document.createElement('span');
      etiqueta.textContent = texto;
      boton.append(ojo, etiqueta);
    } else if (voto === 'super') {
      boton.className = 'accion-superlike';
      const corazon = document.createElement('span');
      corazon.className = 'icono-corazon';
      corazon.setAttribute('aria-hidden', 'true');
      corazon.textContent = '♥';
      const etiqueta = document.createElement('span');
      etiqueta.className = 'texto-accion';
      etiqueta.textContent = texto;
      boton.append(corazon, etiqueta);
    } else {
      boton.textContent = texto;
    }
    boton.addEventListener('click', () => votar(voto));
    return boton;
  });
  acciones.replaceChildren(...botones);
  acciones.classList.toggle('acciones-solo-gestos', ronda === 'ronda2');

  function activarBotones(activos) {
    for (const boton of botones) {
      boton.disabled = !activos || (boton.dataset.voto === 'super' && superUsado);
      if (boton.dataset.voto === 'super') {
        const etiqueta = boton.querySelector('.texto-accion');
        etiqueta.textContent = superUsado ? 'Superlike usado' : 'Superlike';
        boton.setAttribute('aria-label', superUsado
          ? 'Superlike usado'
          : 'Superlike: añade dos puntos si la opción gana');
      }
    }
  }

  function restablecerGesto() {
    elementoTarjeta.classList.remove(
      'arrastrando',
      'marcar-no',
      'marcar-like',
      'salir-izquierda',
      'salir-derecha'
    );
    elementoTarjeta.style.transform = '';
  }

  function cancelarGesto() {
    if (!gesto) return;
    gesto = null;
    restablecerGesto();
  }

  function iniciarGesto(evento) {
    if (!evento.isPrimary || evento.button !== 0 || votoEnCurso || pendientes.length === 0) return;
    if (evento.target instanceof Element && evento.target.closest('button, a, input, select, textarea')) return;

    gesto = {
      pointerId: evento.pointerId,
      inicioX: evento.clientX,
      inicioY: evento.clientY,
      inicioTiempo: performance.now(),
      desplazamientoX: 0,
    };
    elementoTarjeta.setPointerCapture(evento.pointerId);
    elementoTarjeta.classList.add('arrastrando');
  }

  function moverGesto(evento) {
    if (!gesto || gesto.pointerId !== evento.pointerId) return;

    const desplazamientoX = evento.clientX - gesto.inicioX;
    const desplazamientoY = evento.clientY - gesto.inicioY;
    if (Math.abs(desplazamientoY) > 18 && Math.abs(desplazamientoY) > Math.abs(desplazamientoX) * 1.2) {
      cancelarGesto();
      return;
    }

    gesto.desplazamientoX = desplazamientoX;
    elementoTarjeta.style.transform =
      `translateX(${desplazamientoX}px) rotate(${desplazamientoX * 0.035}deg)`;
    elementoTarjeta.classList.toggle('marcar-like', desplazamientoX > 24);
    elementoTarjeta.classList.toggle('marcar-no', desplazamientoX < -24);
  }

  function terminarGesto(evento) {
    if (!gesto || gesto.pointerId !== evento.pointerId) return;

    const { desplazamientoX, inicioTiempo } = gesto;
    const tiempo = Math.max(1, performance.now() - inicioTiempo);
    const distanciaMinima = Math.max(85, elementoTarjeta.clientWidth * 0.24);
    const gestoSuficiente = Math.abs(desplazamientoX) >= distanciaMinima
      || (Math.abs(desplazamientoX) >= 45 && Math.abs(desplazamientoX) / tiempo >= 0.65);
    gesto = null;

    if (gestoSuficiente) {
      votar(desplazamientoX > 0 ? 'like' : 'no', true);
    } else {
      restablecerGesto();
    }
  }

  elementoTarjeta.addEventListener('pointerdown', iniciarGesto);
  elementoTarjeta.addEventListener('pointermove', moverGesto);
  elementoTarjeta.addEventListener('pointerup', terminarGesto);
  elementoTarjeta.addEventListener('pointercancel', cancelarGesto);
  elementoTarjeta.addEventListener('lostpointercapture', cancelarGesto);

  function mostrarError(mensaje) {
    error.textContent = mensaje;
    error.hidden = false;
  }

  function mostrar() {
    const t = pendientes[0];
    restablecerGesto();

    progreso.textContent = `Ronda ${numeroRonda} · ${votadas + 1} de ${estado.totalTarjetas}`;

    if (t.poster) {
      poster.src = t.poster;
      poster.hidden = false;
    } else {
      poster.hidden = true;
    }
    elementoTarjeta.classList.toggle('sin-poster', !t.poster);
    poster.alt = t.titulo;

    titulo.textContent = t.titulo;
    const tipo = t.tipo === 'tv' ? 'Serie' : 'Película';
    meta.textContent = [tipo, t.anio, `★ ${Number(t.nota).toFixed(1)}`]
      .filter(Boolean)
      .join(' · ');
    sinopsis.textContent = t.sinopsis || 'Sin sinopsis disponible.';
    botonSinopsis.hidden = !t.sinopsis;
    if (!botonSinopsis.hidden) {
      botonSinopsis.hidden = sinopsis.scrollHeight <= sinopsis.clientHeight;
    }

    if (pendientes[1]?.poster) new Image().src = pendientes[1].poster;

    error.hidden = true;
    activarBotones(true);
  }

  async function votar(voto, porGesto = false) {
    if (votoEnCurso || pendientes.length === 0) return;
    votoEnCurso = true;
    const tarjeta = pendientes[0];
    estadoVoto.textContent = 'Guardando tu voto…';
    estadoVoto.hidden = false;
    activarBotones(false);

    try {
      let resultado;
      const peticion = api.votar(tarjeta.id, voto);
      if (porGesto) {
        elementoTarjeta.classList.remove('arrastrando', 'marcar-like', 'marcar-no');
        elementoTarjeta.classList.add(voto === 'like' ? 'salir-derecha' : 'salir-izquierda');
        [resultado] = await Promise.all([
          peticion,
          new Promise((resolver) => setTimeout(resolver, 220)),
        ]);
      } else {
        resultado = await peticion;
      }

      votadas++;
      if (voto === 'super') superUsado = true;
      pendientes.shift();
      votoEnCurso = false;

      if (resultado.estado !== ronda || pendientes.length === 0) {
        alCambiar();
        return;
      }
      estadoVoto.textContent = 'Voto guardado.';
      mostrar();
    } catch (e) {
      if (e.estado === 409) {
        votoEnCurso = false;
        alCambiar();
        return;
      }
      votoEnCurso = false;
      restablecerGesto();
      estadoVoto.hidden = true;
      mostrarError(e.message);
      activarBotones(true);
    }
  }

  activarBotones(false);
  try {
    pendientes = await api.tarjetas();
  } catch (e) {
    botonTutorial.disabled = true;
    if (e.estado === 409) {
      alCambiar();
      return;
    }
    mostrarError(e.message);
    return;
  }

  if (pendientes.length === 0) {
    botonTutorial.hidden = true;
    progreso.textContent = 'Esperando a tu pareja…';
    setTimeout(alCambiar, 3000);
    return;
  }
  mostrar();
  if (tutorialDebeMostrarse) iniciarTutorial();
}