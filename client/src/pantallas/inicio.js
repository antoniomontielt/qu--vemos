import { api } from '../api.js';
import { guardarSesion } from '../sesion.js';

export function pantallaInicio(contenedor, alCambiar) {
  contenedor.innerHTML = `
    <main class="inicio">
      <header class="inicio-hero">
        <img class="inicio-logo" src="/home-logo-transparente.webp" alt="" aria-hidden="true" />
        <h1>¿Qué vemos?</h1>
        <p class="inicio-etiqueta">Dos gustos. Una buena historia</p>
        <p>Votad por separado y descubrid qué os apetece ver a los dos.</p>
      </header>
      <button id="crear" class="accion-principal" type="button">Crear una partida</button>
      <div class="separador-inicio"><span>O uníos a una partida</span></div>
      <form id="unirse" class="form-unirse">
        <label for="codigo">Código de partida</label>
        <div class="entrada-codigo">
          <input
            id="codigo"
            name="codigo"
            maxlength="6"
            placeholder="ABC123"
            autocomplete="one-time-code"
            autocapitalize="characters"
            spellcheck="false"
            aria-describedby="ayuda-codigo"
            required
          />
          <button type="submit">Unirme</button>
        </div>
        <small id="ayuda-codigo">Introduce el código de 6 caracteres que te ha compartido tu pareja.</small>
      </form>
      <p id="error" role="alert" hidden></p>
      <footer class="pie-inicio">
        <p>Desarrollado por <strong>Antonio Montiel</strong></p>
        <nav class="enlaces-inicio" aria-label="Enlaces del proyecto">
          <a href="https://github.com/antoniomontielt/qu--vemos" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href="https://antoniomontiel.vercel.app/" target="_blank" rel="noopener noreferrer">Portfolio</a>
          <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">API de TMDB</a>
        </nav>
      </footer>
    </main>
  `;

  const error = contenedor.querySelector('#error');
  const crear = contenedor.querySelector('#crear');
  const formularioUnirse = contenedor.querySelector('#unirse');
  const codigo = formularioUnirse.elements.codigo;

  const mostrarError = (mensaje) => {
    error.textContent = mensaje;
    error.hidden = false;
  };

  async function entrar(accion, boton, textoCargando) {
    error.hidden = true;
    const textoOriginal = boton.textContent;
    const botones = [...contenedor.querySelectorAll('button')];
    botones.forEach((elemento) => {
      elemento.disabled = true;
    });
    boton.textContent = textoCargando;

    try {
      const { codigo, token } = await accion();
      guardarSesion({ codigo, token });
      alCambiar();
    } catch (e) {
      mostrarError(e.message);
      botones.forEach((elemento) => {
        elemento.disabled = false;
      });
      boton.textContent = textoOriginal;
    }
  }

  crear.addEventListener('click', () => {
    entrar(() => api.crearPartida(), crear, 'Creando partida…');
  });

  codigo.addEventListener('input', () => {
    const posicion = codigo.selectionStart;
    codigo.value = codigo.value.toUpperCase().replace(/\s/g, '').slice(0, 6);
    codigo.setSelectionRange(Math.min(posicion, codigo.value.length), Math.min(posicion, codigo.value.length));
  });

  formularioUnirse.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const codigoPartida = codigo.value.trim().toUpperCase();
    entrar(() => api.unirse(codigoPartida), formularioUnirse.querySelector('button'), 'Uniéndome…');
  });
}