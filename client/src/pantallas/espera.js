import { borrarSesion } from '../sesion.js';
import { crearAccionesCodigo } from '../codigo.js';

export function pantallaEspera(contenedor, estado) {
  let titulo = 'Un momento…';
  let detalle = '';
  const enRonda = estado.estado === 'ronda1' || estado.estado === 'ronda2';
  const mostrarCodigo = !estado.pareja.unida && estado.estado === 'esperando';

  if (enRonda) {
    const numeroRonda = estado.estado === 'ronda1' ? 1 : 2;
    titulo = 'Has terminado esta ronda';
    detalle = `Has votado todas las opciones de la ronda ${numeroRonda}. Tu pareja lleva ${estado.pareja.votadas} de ${estado.totalTarjetas}. En cuanto termine, podréis continuar.`;
  } else if (estado.estado === 'ronda3' && estado.yo.rankingEnviado) {
    titulo = 'Ranking enviado';
    detalle = 'Tu orden está guardado. Estamos esperando a que tu pareja termine su ranking.';
  } else if (estado.estado === 'generando') {
    titulo = 'Preparando las opciones';
    detalle = 'Estamos buscando títulos que os gusten a los dos.';
  } else if (mostrarCodigo) {
    titulo = 'Esperando a tu pareja';
    detalle = 'Pásale este código para que se una:';
  } else if (!estado.pareja.preferenciasGuardadas) {
    titulo = 'Tu pareja está eligiendo';
    detalle = 'En cuanto termine, empezaréis.';
  }

  contenedor.innerHTML = `
    <main>
      <h1></h1>
      <p class="detalle" role="status" aria-live="polite"></p>
      <strong class="codigo" hidden></strong>
      <div class="acciones-codigo" hidden></div>
      <img class="animacion-espera" src="/spinner-256.png" alt="" aria-hidden="true" width="128" height="128" hidden />
    </main>
  `;

  contenedor.querySelector('h1').textContent = titulo;
  contenedor.querySelector('.detalle').textContent = detalle;

  const animacion = contenedor.querySelector('.animacion-espera');
  if (enRonda
    || (estado.estado === 'ronda3' && estado.yo.rankingEnviado)
    || estado.estado === 'generando'
    || estado.estado === 'esperando') {
    animacion.hidden = false;
  }

  if (mostrarCodigo) {
    const codigo = contenedor.querySelector('.codigo');
    codigo.textContent = estado.codigo;
    codigo.hidden = false;
    const accionesCodigo = contenedor.querySelector('.acciones-codigo');
    accionesCodigo.replaceWith(crearAccionesCodigo(estado.codigo));
  }
}

export function pantallaSiguienteRonda(contenedor, detalle, textoBoton, alIniciar) {
  contenedor.innerHTML = `
    <main class="pantalla-siguiente-ronda">
      <h1>Siguiente Ronda</h1>
      <p class="detalle"></p>
      <button class="continuar-ronda" type="button"></button>
    </main>
  `;

  contenedor.querySelector('.detalle').textContent = detalle;
  const boton = contenedor.querySelector('.continuar-ronda');
  boton.textContent = textoBoton;
  boton.addEventListener('click', alIniciar);
}

export function pantallaSinFinalistas(contenedor, _estado, alCambiar) {
  contenedor.innerHTML = `
    <main>
      <h1>No hay opciones para continuar</h1>
      <p class="detalle">
        No hay opciones para continuar. Podéis crear otra partida con preferencias más amplias.
      </p>
      <button type="button">Volver al inicio</button>
      <p id="error" role="alert" hidden></p>
    </main>
  `;

  contenedor.querySelector('button').addEventListener('click', () => {
    if (!borrarSesion()) {
      const error = contenedor.querySelector('#error');
      error.textContent = 'No se pudo borrar la sesión de este navegador. Comprueba los permisos de almacenamiento.';
      error.hidden = false;
      return;
    }
    alCambiar();
  });
}

export function pantallaPendiente(contenedor, estado) {
  contenedor.innerHTML = '<main><h1>Próximamente</h1><p class="detalle"></p></main>';
  contenedor.querySelector('.detalle').textContent =
    `Partida ${estado.codigo}: estado "${estado.estado}" (pantalla pendiente).`;
}