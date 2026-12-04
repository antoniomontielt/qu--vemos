const CLAVE = 'cine-en-pareja:sesion';
const CLAVE_BORRADOR_PREFERENCIAS = 'cine-en-pareja:borrador-preferencias';
const CLAVE_BORRADOR_RANKING = 'cine-en-pareja:borrador-ranking';
const CLAVE_AVISO_AMPLIACION = 'cine-en-pareja:aviso-ampliacion';
const CLAVE_TUTORIAL_VOTACION = 'cine-en-pareja:tutorial-votacion';

function claveBorradorRanking(codigo) {
  return `${CLAVE_BORRADOR_RANKING}:${codigo}`;
}

function claveBorradorPreferencias(sesion) {
  return `${CLAVE_BORRADOR_PREFERENCIAS}:${sesion.codigo}:${sesion.token}`;
}

export function guardarBorradorPreferencias(sesion, preferencias) {
  try {
    localStorage.setItem(claveBorradorPreferencias(sesion), JSON.stringify(preferencias));
    return null;
  } catch (error) {
    return error;
  }
}

export function obtenerBorradorPreferencias(sesion) {
  try {
    const borrador = localStorage.getItem(claveBorradorPreferencias(sesion));
    if (borrador === null) return { preferencias: null, error: null };

    const preferencias = JSON.parse(borrador);
    const tipoValido = preferencias.tipo === null || ['movie', 'tv'].includes(preferencias.tipo);
    const listasValidas = ['generos', 'generosExcluidos', 'plataformas'].every((nombre) => (
      Array.isArray(preferencias[nombre]) && preferencias[nombre].every(Number.isInteger)
    ));
    const duracionValida = preferencias.duracionMax === null
      || Number.isInteger(preferencias.duracionMax);
    if (!tipoValido || !listasValidas || !duracionValida) {
      throw new Error('El borrador de preferencias guardado no es válido.');
    }

    return { preferencias, error: null };
  } catch (error) {
    return { preferencias: null, error };
  }
}

export function borrarBorradorPreferencias(sesion) {
  try {
    localStorage.removeItem(claveBorradorPreferencias(sesion));
    return null;
  } catch (error) {
    return error;
  }
}

function claveTutorialVotacion(codigo) {
  return `${CLAVE_TUTORIAL_VOTACION}:${codigo}`;
}

export function consultarTutorialVotacion(codigo) {
  try {
    return {
      visto: localStorage.getItem(claveTutorialVotacion(codigo)) === 'visto',
      error: null,
    };
  } catch (error) {
    return { visto: false, error };
  }
}

export function marcarTutorialVotacionVisto(codigo) {
  try {
    localStorage.setItem(claveTutorialVotacion(codigo), 'visto');
    return null;
  } catch (error) {
    return error;
  }
}

export function guardarSesion(sesion) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(sesion));
  } catch {
    // Sin almacenamiento disponible: la sesión solo vivirá hasta recargar.
  }
}

export function obtenerSesion() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE));
  } catch {
    return null;
  }
}

export function borrarSesion() {
  try {
    localStorage.removeItem(CLAVE);
    return true;
  } catch {
    return false;
  }
}

export function guardarBorradorRanking(codigo, orden) {
  try {
    localStorage.setItem(claveBorradorRanking(codigo), JSON.stringify(orden));
    return null;
  } catch (error) {
    return error;
  }
}

export function obtenerBorradorRanking(codigo) {
  try {
    const borrador = localStorage.getItem(claveBorradorRanking(codigo));
    if (borrador === null) return { orden: null, error: null };

    const orden = JSON.parse(borrador);
    if (!Array.isArray(orden) || !orden.every(Number.isInteger)) {
      throw new Error('El borrador del ranking guardado no es válido.');
    }
    return { orden, error: null };
  } catch (error) {
    return { orden: null, error };
  }
}

export function borrarBorradorRanking(codigo) {
  try {
    localStorage.removeItem(claveBorradorRanking(codigo));
    return null;
  } catch (error) {
    return error;
  }
}

export function guardarAvisoAmpliacion(codigo, nuevas) {
  try {
    sessionStorage.setItem(CLAVE_AVISO_AMPLIACION, JSON.stringify({ codigo, nuevas }));
    return null;
  } catch (error) {
    return error;
  }
}

export function consumirAvisoAmpliacion(codigo) {
  try {
    const aviso = sessionStorage.getItem(CLAVE_AVISO_AMPLIACION);
    if (aviso === null) return { nuevas: null, error: null };

    sessionStorage.removeItem(CLAVE_AVISO_AMPLIACION);
    const datos = JSON.parse(aviso);
    if (datos.codigo !== codigo) return { nuevas: null, error: null };
    if (!Number.isInteger(datos.nuevas) || datos.nuevas < 0) {
      throw new Error('El aviso de ampliación guardado no es válido.');
    }
    return { nuevas: datos.nuevas, error: null };
  } catch (error) {
    return { nuevas: null, error };
  }
}