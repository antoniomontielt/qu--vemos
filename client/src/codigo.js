function copiarConFallback(texto) {
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.setAttribute('readonly', '');
  campo.style.position = 'fixed';
  campo.style.opacity = '0';
  document.body.append(campo);
  campo.select();

  try {
    if (!document.execCommand('copy')) {
      throw new Error('El navegador no permitió copiar el código.');
    }
  } finally {
    campo.remove();
  }
}

async function copiarTexto(texto) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      return;
    } catch {
      copiarConFallback(texto);
      return;
    }
  }

  copiarConFallback(texto);
}

export function crearAccionesCodigo(codigo) {
  const acciones = document.createElement('div');
  acciones.className = 'compartir-codigo';

  const copiar = document.createElement('button');
  copiar.type = 'button';
  copiar.textContent = 'Copiar código';

  const compartir = document.createElement('button');
  compartir.type = 'button';
  compartir.textContent = 'Compartir';
  compartir.hidden = typeof navigator.share !== 'function';

  const estado = document.createElement('p');
  estado.className = 'estado-codigo sr-only';
  estado.setAttribute('role', 'status');
  estado.setAttribute('aria-live', 'polite');
  const botones = document.createElement('div');
  botones.className = 'botones-codigo';
  botones.classList.toggle('solo-copiar', compartir.hidden);

  function mostrarEstado(mensaje, esError = false, soloLector = false) {
    estado.textContent = mensaje;
    estado.classList.toggle('error', esError);
    estado.classList.toggle('sr-only', soloLector || (!esError && !mensaje));
  }

  copiar.addEventListener('click', async () => {
    copiar.disabled = true;
    copiar.textContent = 'Copiando…';
    copiar.classList.remove('copiado');
    mostrarEstado('');
    try {
      await copiarTexto(codigo);
      copiar.textContent = 'Código copiado';
      copiar.classList.add('copiado');
      mostrarEstado('Código copiado.', false, true);
      window.setTimeout(() => {
        copiar.textContent = 'Copiar código';
        copiar.classList.remove('copiado');
        copiar.disabled = false;
      }, 2000);
    } catch (error) {
      copiar.textContent = 'Copiar código';
      copiar.disabled = false;
      mostrarEstado(`No se pudo copiar el código: ${error.message}`, true);
    }
  });

  compartir.addEventListener('click', async () => {
    compartir.disabled = true;
    mostrarEstado('');
    try {
      await navigator.share({
        title: 'Cine en pareja',
        text: `Únete a mi partida de Cine en pareja con el código ${codigo}.`,
      });
      mostrarEstado('Partida compartida.');
    } catch (error) {
      if (error.name !== 'AbortError') {
        mostrarEstado(`No se pudo compartir el código: ${error.message}`, true);
      }
    } finally {
      compartir.disabled = false;
    }
  });

  botones.append(copiar, compartir);
  acciones.append(botones, estado);
  return acciones;
}
