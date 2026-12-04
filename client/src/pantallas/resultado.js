import { api } from '../api.js';
import { borrarSesion } from '../sesion.js';

function crearTarjeta(titulo, clase = '') {
  const tarjeta = document.createElement('article');
  tarjeta.className = `tarjeta ${clase}`.trim();

  const poster = document.createElement('img');
  poster.className = 'poster';
  poster.alt = '';
  poster.hidden = !titulo.poster;
  if (titulo.poster) {
    poster.src = titulo.poster;
    poster.alt = `Cartel de ${titulo.titulo}`;
    poster.addEventListener('error', () => {
      poster.hidden = true;
    });
  }

  const info = document.createElement('div');
  info.className = 'info';

  const nombre = document.createElement('h2');
  nombre.className = 'titulo';
  nombre.textContent = titulo.titulo;

  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent = [
    titulo.tipo === 'tv' ? 'Serie' : 'Película',
    titulo.anio,
    titulo.nota == null ? null : `★ ${Number(titulo.nota).toFixed(1)}`,
  ].filter(Boolean).join(' · ');

  const sinopsis = document.createElement('p');
  sinopsis.className = 'sinopsis';
  sinopsis.textContent = titulo.sinopsis || 'Sin sinopsis disponible.';

  info.append(nombre, meta, sinopsis);
  tarjeta.append(poster, info);
  return tarjeta;
}

function crearDesglose(titulo) {
  const detalle = document.createElement('details');
  detalle.className = 'desglose-puntos';

  const formatearPuntos = (puntos) =>
    `${puntos > 0 ? '+' : ''}${puntos} ${Math.abs(puntos) === 1 ? 'punto' : 'puntos'}`;
  const resumen = document.createElement('summary');
  resumen.textContent = `Desglose (${formatearPuntos(titulo.puntos)})`;

  const lista = document.createElement('ul');
  const agregarLinea = (texto) => {
    const linea = document.createElement('li');
    linea.textContent = texto;
    lista.append(linea);
  };
  const desglose = titulo.desglose;

  if (desglose.posiciones.length > 0) {
    for (const ranking of desglose.posiciones) {
      agregarLinea(
        `Jugador ${ranking.jugador}: puesto ${ranking.posicion} (${formatearPuntos(ranking.puntos)})`
      );
    }
  } else {
    agregarLinea('Era la única finalista; no hizo falta ordenar opciones.');
  }

  agregarLinea(
    `Superlikes: ${desglose.superlikes} (${formatearPuntos(desglose.puntosSuperlikes)})`
  );
  if (desglose.vistosPor.length > 0) {
    const jugadores = desglose.vistosPor.map((numero) => `Jugador ${numero}`).join(' y ');
    agregarLinea(`Marcada «Ya vista» por ${jugadores} (${formatearPuntos(desglose.puntosYaVista)})`);
  } else {
    agregarLinea(`Sin penalización por «Ya vista» (${formatearPuntos(0)}).`);
  }
  agregarLinea(`Total: ${formatearPuntos(titulo.puntos)}.`);

  detalle.append(resumen, lista);
  return detalle;
}

export function pantallaResultado(contenedor, estado, alCambiar) {
  contenedor.innerHTML = `
    <main class="resultado">
      <p class="progreso" role="status" aria-live="polite">Calculando el resultado…</p>
      <section class="ganadora">
        <h1>¡Ya tenéis qué ver!</h1>
        <p class="motivo"></p>
        <div class="tarjeta-elegida"></div>
      </section>
      <section class="otras-opciones" hidden>
        <h2>Otras opciones finalistas</h2>
        <p class="detalle">
          Cada puesto suma puntos según el número de finalistas. El superlike añade 2 puntos y «Ya vista» resta 1.
          En empate, gana la menor diferencia entre puestos; después, la mejor nota de TMDB y el orden original de la ronda.
        </p>
        <ol class="ranking"></ol>
      </section>
      <p id="error" role="alert" hidden></p>
      <button class="reintentar" type="button" hidden>Volver a intentar</button>
      <section class="nueva-partida">
        <p class="detalle">¿Queréis elegir otra cosa? Volved al inicio para crear una partida y compartir el código.</p>
        <button class="crear-partida" type="button">Nueva partida</button>
      </section>
    </main>
  `;

  const progreso = contenedor.querySelector('.progreso');
  const ganadora = contenedor.querySelector('.ganadora');
  const motivo = contenedor.querySelector('.motivo');
  const tarjetaElegida = contenedor.querySelector('.tarjeta-elegida');
  const otrasOpciones = contenedor.querySelector('.otras-opciones');
  const ranking = contenedor.querySelector('.ranking');
  const error = contenedor.querySelector('#error');
  const reintentar = contenedor.querySelector('.reintentar');
  const nuevaPartida = contenedor.querySelector('.crear-partida');

  async function cargarResultado() {
    progreso.hidden = false;
    error.hidden = true;
    reintentar.hidden = true;
    ganadora.hidden = true;
    otrasOpciones.hidden = true;

    try {
      const resultado = await api.resultado();
      if (!resultado?.ganadora) {
        throw new Error('El resultado todavía no está disponible.');
      }

      progreso.hidden = true;
      motivo.textContent = resultado.motivo;
      tarjetaElegida.replaceChildren(
        crearTarjeta(resultado.ganadora, 'tarjeta-ganadora'),
        crearDesglose(resultado.ganadora)
      );
      ganadora.hidden = false;

      const restantes = resultado.ranking.filter((titulo) => titulo.id !== resultado.ganadora.id);
      if (restantes.length > 0) {
        ranking.replaceChildren(...restantes.map((titulo) => {
          const item = document.createElement('li');
          const nombre = document.createElement('h3');
          nombre.textContent = `${titulo.titulo} · ${titulo.puntos} puntos`;
          item.append(nombre, crearDesglose(titulo));
          return item;
        }));
        otrasOpciones.hidden = false;
      }
    } catch (e) {
      progreso.hidden = true;
      error.textContent = e.message;
      error.hidden = false;
      reintentar.hidden = false;
    }
  }

  reintentar.addEventListener('click', () => {
    cargarResultado();
  });

  nuevaPartida.addEventListener('click', () => {
    if (!borrarSesion()) {
      error.textContent = 'No se pudo borrar la sesión de este navegador. Comprueba los permisos de almacenamiento.';
      error.hidden = false;
      return;
    }
    alCambiar();
  });

  cargarResultado();
}
