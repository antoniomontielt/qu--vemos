import { api } from '../api.js';
import { guardarAvisoAmpliacion, obtenerSesion } from '../sesion.js';

export function pantallaAmpliar(contenedor, estado, alCambiar) {
  const agotada = estado.estado === 'ronda1_agotada';
  const titulo = agotada ? 'No quedan más opciones nuevas' : 'Busquemos más opciones';
  const detalle = agotada
    ? 'Ya no hay más títulos con vuestros filtros. Podéis continuar con las coincidencias que haya; si no queda ninguna opción elegible, os lo indicaremos.'
    : 'Ya habéis votado todas las opciones y faltan coincidencias. Podemos buscar más títulos con vuestros filtros.';
  const textoBoton = agotada ? 'Continuar a la ronda 2' : 'Buscar más opciones';

  contenedor.innerHTML = `
    <main class="ampliar-ronda">
      <h1></h1>
      <p class="detalle"></p>
      <p class="estado-accion" role="status" aria-live="polite" hidden></p>
      <p id="error" role="alert" hidden></p>
      <button type="button"></button>
    </main>
  `;

  const boton = contenedor.querySelector('button');
  const estadoAccion = contenedor.querySelector('.estado-accion');
  const error = contenedor.querySelector('#error');
  const sesion = obtenerSesion();

  contenedor.querySelector('h1').textContent = titulo;
  contenedor.querySelector('.detalle').textContent = detalle;
  boton.textContent = textoBoton;

  boton.addEventListener('click', async () => {
    boton.disabled = true;
    error.hidden = true;
    estadoAccion.textContent = agotada
      ? 'Preparando la siguiente ronda…'
      : 'Buscando títulos nuevos…';
    estadoAccion.hidden = false;

    try {
      if (agotada) {
        await api.continuar();
      } else {
        const resultado = await api.ampliar();
        if (resultado.nuevas > 0) {
          const errorAviso = guardarAvisoAmpliacion(sesion.codigo, resultado.nuevas);
          if (errorAviso) {
            console.error('No se pudo guardar el aviso de títulos añadidos.', errorAviso);
          }
        }
      }
      alCambiar();
    } catch (e) {
      if (e.estado === 409) {
        alCambiar();
        return;
      }
      estadoAccion.hidden = true;
      error.textContent = e.message;
      error.hidden = false;
      boton.disabled = false;
    }
  });
}
