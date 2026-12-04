import { api } from '../api.js';
import { crearAccionesCodigo } from '../codigo.js';
import {
  borrarBorradorPreferencias,
  guardarBorradorPreferencias,
  obtenerBorradorPreferencias,
  obtenerSesion,
} from '../sesion.js';

const PASOS = [
  'Contenido',
  'Géneros incluidos',
  'Géneros excluidos',
  'Duración',
  'Plataformas',
  'Resumen',
];

const DURACIONES = {
  movie: [
    { valor: 90, texto: 'Hasta 1 h 30' },
    { valor: 120, texto: 'Hasta 2 h' },
    { valor: 150, texto: 'Hasta 2 h 30' },
    { valor: 600, texto: 'Sin límite' },
  ],
  tv: [
    { valor: 30, texto: 'Hasta 30 min por episodio' },
    { valor: 45, texto: 'Hasta 45 min por episodio' },
    { valor: 60, texto: 'Hasta 1 h por episodio' },
    { valor: 600, texto: 'Sin límite' },
  ],
};

function textoAviso(estado) {
  if (estado.estado === 'sin_titulos') {
    return 'No hemos encontrado títulos con vuestras preferencias. Probad a ampliarlas.';
  }
  if (estado.estado === 'sin_coincidencia') {
    const nombres = {
      tipo: 'el tipo (película o serie)',
      generos: 'los géneros',
      plataformas: 'las plataformas',
    };
    const lista = estado.conflictos.map((conflicto) => nombres[conflicto]).join(' y ');
    return `No coincidís en ${lista}. Ajustad vuestras preferencias para continuar.`;
  }
  return null;
}

function preferenciasIniciales(estado, errorBorrador) {
  const guardadas = estado.yo.preferencias;
  const fuente = errorBorrador ? guardadas : estado.borradorPreferencias ?? guardadas;
  return {
    tipo: fuente?.tipo ?? null,
    generos: [...(fuente?.generos ?? [])],
    generosExcluidos: [...(fuente?.generosExcluidos ?? [])],
    duracionMax: fuente?.duracionMax ?? null,
    plataformas: [...(fuente?.plataformas ?? [])],
  };
}

export function pantallaPreferencias(contenedor, estado, alCambiar) {
  const sesion = obtenerSesion();
  const esAnfitrion = estado.yo.numero === 1;
  const pasos = esAnfitrion ? PASOS : PASOS.filter((nombre) => nombre !== 'Plataformas');
  const borrador = obtenerBorradorPreferencias(sesion);
  if (borrador.error) {
    console.error('No se pudo recuperar el borrador de preferencias.', borrador.error);
  }

  const preferencias = preferenciasIniciales(
    { ...estado, borradorPreferencias: borrador.preferencias },
    borrador.error
  );
  if (!esAnfitrion) preferencias.plataformas = [];
  const nombres = {
    generos: [],
    generosExcluidos: [],
    plataformas: [],
  };

  let paso = 0;
  let tipoOpcionesCargadas = null;
  let opcionesGeneros = [];
  let opcionesPlataformas = [];
  let busquedaPlataformas = '';
  let cargando = false;
  let guardando = false;
  let sondeoPlataformas = null;
  let mensajeError = borrador.error
    ? 'No se pudieron recuperar los cambios guardados. Podéis volver a elegir las preferencias.'
    : '';

  contenedor.innerHTML = `
    <main class="pantalla-preferencias">
      <header class="cabecera-preferencias">
        <p>Código de la partida</p>
        <div class="fila-codigo">
          <strong class="codigo"></strong>
          <div class="acciones-codigo"></div>
        </div>
        <h1>Elegid vuestras preferencias</h1>
      </header>
      <p class="aviso-preferencias" role="alert" hidden></p>
      <section class="asistente-preferencias" aria-labelledby="titulo-paso">
        <div class="progreso-preferencias">
          <p class="contador-paso" aria-live="polite"></p>
          <progress value="1" aria-label="Progreso de preferencias"></progress>
        </div>
        <div class="contenido-paso"></div>
        <p class="ayuda-preferencias"></p>
        <p class="error-preferencias" role="alert" hidden></p>
        <div class="controles-paso">
          <button class="volver-paso" type="button">Volver</button>
          <button class="cambiar-preferencias" type="button" hidden>Editar preferencias</button>
          <button class="continuar-paso" type="button"></button>
        </div>
      </section>
    </main>
  `;

  const raizPreferencias = contenedor.querySelector('.asistente-preferencias');
  contenedor.querySelector('.codigo').textContent = estado.codigo;
  contenedor.querySelector('.acciones-codigo').replaceWith(crearAccionesCodigo(estado.codigo));

  const textoDelAviso = textoAviso(estado);
  if (textoDelAviso) {
    const aviso = contenedor.querySelector('.aviso-preferencias');
    aviso.textContent = textoDelAviso;
    aviso.hidden = false;
  }

  const contenido = contenedor.querySelector('.contenido-paso');
  const contadorPaso = contenedor.querySelector('.contador-paso');
  const progreso = contenedor.querySelector('.progreso-preferencias progress');
  progreso.max = pasos.length;
  const ayuda = contenedor.querySelector('.ayuda-preferencias');
  const error = contenedor.querySelector('.error-preferencias');
  const controles = contenedor.querySelector('.controles-paso');
  const volver = contenedor.querySelector('.volver-paso');
  const cambiar = contenedor.querySelector('.cambiar-preferencias');
  const continuar = contenedor.querySelector('.continuar-paso');

  function cancelarSondeoPlataformas() {
    if (sondeoPlataformas !== null) {
      clearTimeout(sondeoPlataformas);
      sondeoPlataformas = null;
    }
  }

  function sondearPlataformasAnfitrion() {
    sondeoPlataformas = null;
    if (esAnfitrion
      || pasos[paso] !== 'Resumen'
      || guardando
      || Array.isArray(estado.plataformasAnfitrion)
      || !contenedor.contains(raizPreferencias)) {
      cancelarSondeoPlataformas();
      return;
    }

    api.estado()
      .then((estadoActual) => {
        if (guardando
          || pasos[paso] !== 'Resumen'
          || !contenedor.contains(raizPreferencias)) return;
        estado.plataformasAnfitrion = estadoActual.plataformasAnfitrion ?? null;
        if (Array.isArray(estado.plataformasAnfitrion)) {
          mensajeError = '';
          dibujarPaso();
        }
      })
      .catch((errorConsulta) => {
        if (guardando
          || pasos[paso] !== 'Resumen'
          || !contenedor.contains(raizPreferencias)) return;
        mensajeError = `No se pudo consultar la selección del anfitrión: ${errorConsulta.message}`;
        dibujarPaso();
      })
      .finally(() => {
        if (!esAnfitrion
          && pasos[paso] === 'Resumen'
          && !guardando
          && !Array.isArray(estado.plataformasAnfitrion)
          && contenedor.contains(raizPreferencias)) {
          sondeoPlataformas = setTimeout(sondearPlataformasAnfitrion, 3000);
        }
      });
  }

  function guardarBorrador() {
    const errorGuardado = guardarBorradorPreferencias(sesion, preferencias);
    if (errorGuardado) {
      console.error('No se pudo guardar el borrador de preferencias.', errorGuardado);
      mensajeError = 'No se pudieron guardar los cambios en este navegador. Seguid con cuidado: si recargáis, podrían perderse.';
    }
  }

  function crearChip(texto, seleccionado, alPulsar, opciones = {}) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `chip-preferencia${seleccionado ? ' seleccionada' : ''}`;
    chip.setAttribute('aria-pressed', String(seleccionado));
    const etiqueta = document.createElement('span');
    etiqueta.className = 'texto-chip';
    etiqueta.textContent = texto;
    chip.append(etiqueta);
    if (opciones.focusKey) chip.dataset.focusKey = opciones.focusKey;
    if (opciones.deshabilitado) {
      chip.disabled = true;
      chip.setAttribute('aria-label', `${texto}, ${opciones.motivo}`);
      const estadoChip = document.createElement('small');
      estadoChip.className = 'motivo-chip';
      estadoChip.textContent = opciones.motivo;
      chip.append(estadoChip);
    } else {
      chip.addEventListener('click', alPulsar);
    }
    return chip;
  }

  function alternarValor(lista, valor) {
    return lista.includes(valor)
      ? lista.filter((actual) => actual !== valor)
      : [...lista, valor];
  }

  function alternarGenero(grupo, genero) {
    const opuesto = grupo === 'generos' ? 'generosExcluidos' : 'generos';
    if (preferencias[opuesto].includes(genero.id)) return;
    preferencias[grupo] = alternarValor(preferencias[grupo], genero.id);
    guardarBorrador();
    dibujarPaso();
  }

  function dibujarOpcionesGeneros(grupo) {
    const incluidos = grupo === 'generos';
    const opuesto = incluidos ? 'generosExcluidos' : 'generos';
    const opciones = opcionesGeneros.map((genero) => {
      const seleccionado = preferencias[grupo].includes(genero.id);
      const motivo = preferencias[opuesto].includes(genero.id)
        ? incluidos ? 'Excluido' : 'Incluido'
        : '';
      return crearChip(
        genero.name,
        seleccionado,
        () => alternarGenero(grupo, genero),
        {
          focusKey: `genero-${grupo}-${genero.id}`,
          deshabilitado: Boolean(motivo),
          motivo,
        }
      );
    });
    const lista = document.createElement('div');
    lista.className = 'lista lista-generos';
    lista.setAttribute('aria-label', incluidos ? 'Géneros que os gustan' : 'Géneros excluidos');
    lista.replaceChildren(...opciones);
    return lista;
  }

  function dibujarResumen() {
    const tipo = preferencias.tipo === 'movie' ? 'Películas' : 'Series';
    const duracion = DURACIONES[preferencias.tipo]
      .find((opcion) => opcion.valor === preferencias.duracionMax)?.texto ?? 'Sin seleccionar';
    const plataformasResumen = esAnfitrion
      ? preferencias.plataformas
      : estado.plataformasAnfitrion ?? null;
    const plataformasTexto = plataformasResumen === null
      ? ['Pendientes de elección del anfitrión']
      : plataformasResumen.length > 0
        ? plataformasResumen.map((id) => nombres.plataformas[id] ?? `Plataforma ${id}`)
        : ['Sin filtro'];
    const titulo = document.createElement('h2');
    titulo.id = 'titulo-paso';
    titulo.tabIndex = -1;
    titulo.textContent = '¡Todo listo para buscar!';
    const filas = [
      ['Contenido', [tipo]],
      ['Géneros incluidos', preferencias.generos.map((id) => nombres.generos[id] ?? `Género ${id}`)],
      ['Géneros excluidos', preferencias.generosExcluidos.map((id) => nombres.generos[id] ?? `Género ${id}`)],
      ['Duración', [duracion]],
      [esAnfitrion ? 'Plataformas' : 'Plataformas (anfitrión)', plataformasTexto],
    ];

    const lista = document.createElement('dl');
    lista.className = 'resumen-pasos';
    for (const [titulo, valores] of filas) {
      const term = document.createElement('dt');
      term.textContent = titulo;
      const descripcion = document.createElement('dd');
      if (valores.length === 0) {
        descripcion.textContent = 'Ninguno';
      } else {
        const chips = valores.map((valor) => {
          const chip = document.createElement('span');
          chip.className = 'chip-resumen';
          chip.textContent = valor;
          return chip;
        });
        descripcion.replaceChildren(...chips);
      }
      lista.append(term, descripcion);
    }
    if (esAnfitrion) {
      contenido.replaceChildren(titulo, lista);
    } else {
      const notaPlataformas = document.createElement('p');
      notaPlataformas.className = 'detalle';
      notaPlataformas.textContent = 'El anfitrión elige las plataformas que se aplicarán a la partida.';
      contenido.replaceChildren(titulo, lista, notaPlataformas);
    }
  }

  function dibujarPaso({ conservarFoco = true } = {}) {
    const focoAnterior = conservarFoco ? document.activeElement?.dataset.focusKey : null;
    const posicionesScroll = [...contenido.querySelectorAll('.lista')].map((lista) => lista.scrollTop);
    const esResumen = pasos[paso] === 'Resumen';
    const esPasoPlataformas = pasos[paso] === 'Plataformas';
    contadorPaso.textContent = `Paso ${paso + 1} de ${pasos.length} · ${pasos[paso]}`;
    progreso.value = paso + 1;
    error.textContent = mensajeError;
    error.hidden = !mensajeError;
    controles.classList.toggle('sin-volver', paso === 0);
    controles.classList.toggle('resumen', esResumen);
    volver.hidden = paso === 0 || guardando || cargando;
    cambiar.hidden = !esResumen || guardando || cargando;
    continuar.disabled = guardando
      || cargando
      || (paso === 0 && !preferencias.tipo)
      || (paso === 1 && preferencias.generos.length === 0)
      || (paso === 3 && preferencias.duracionMax === null)
      || (esPasoPlataformas && opcionesPlataformas.length > 0 && preferencias.plataformas.length === 0);
    if (guardando) continuar.textContent = 'Guardando preferencias…';
    else if (cargando) continuar.textContent = 'Cargando opciones…';
    else if (esResumen) {
      continuar.textContent = `Buscar ${preferencias.tipo === 'movie' ? 'películas' : 'series'}`;
    } else if (paso === 0 && mensajeError && !tipoOpcionesCargadas) {
      continuar.textContent = 'Reintentar';
    } else if (paso === 2 && preferencias.generosExcluidos.length === 0) {
      continuar.textContent = 'Continuar sin excluir';
    } else {
      continuar.textContent = 'Continuar';
    }

    if (paso === 0) dibujarContenidoTipo();
    else if (paso === 1) dibujarContenidoGeneros();
    else if (paso === 2) dibujarContenidoExclusion();
    else if (paso === 3) dibujarContenidoDuracion();
    else if (esPasoPlataformas) dibujarContenidoPlataformas();
    else dibujarResumen();
    if (esResumen) {
      ayuda.textContent = esAnfitrion
        ? 'Ya tenéis la búsqueda preparada. Si queréis, podéis editar vuestras preferencias.'
        : 'Revisad las plataformas elegidas por el anfitrión antes de continuar.';
    }

    if (mensajeError && paso === 0 && !preferencias.tipo) continuar.disabled = true;
    [...contenido.querySelectorAll('.lista')].forEach((lista, indice) => {
      lista.scrollTop = posicionesScroll[indice] ?? 0;
    });
    if (focoAnterior) {
      contenido.querySelector(`[data-focus-key="${focoAnterior}"]`)?.focus();
    }
  }

  function dibujarContenidoTipo() {
    const titulo = document.createElement('h2');
    titulo.id = 'titulo-paso';
    titulo.tabIndex = -1;
    titulo.textContent = '¿Qué os apetece ver?';
    const descripcion = document.createElement('p');
    descripcion.className = 'detalle';
    descripcion.textContent = 'Podéis elegir entre películas o series.';
    const opciones = document.createElement('div');
    opciones.className = 'opciones-tipo';

    for (const [tipo, texto, icono] of [
      ['movie', 'Película', '🎬'],
      ['tv', 'Serie', '📺'],
    ]) {
      const opcion = document.createElement('button');
      opcion.type = 'button';
      opcion.className = `opcion-tipo${preferencias.tipo === tipo ? ' seleccionada' : ''}`;
      opcion.disabled = cargando || guardando;
      opcion.setAttribute('aria-pressed', String(preferencias.tipo === tipo));
      opcion.dataset.focusKey = `tipo-${tipo}`;
      const imagen = document.createElement('span');
      imagen.className = 'icono-tipo';
      imagen.setAttribute('aria-hidden', 'true');
      imagen.textContent = icono;
      const etiqueta = document.createElement('span');
      etiqueta.textContent = texto;
      opcion.append(imagen, etiqueta);
      opcion.addEventListener('click', () => {
        if (preferencias.tipo !== tipo) {
          preferencias.tipo = tipo;
          preferencias.generos = [];
          preferencias.generosExcluidos = [];
          preferencias.duracionMax = null;
          preferencias.plataformas = [];
          opcionesGeneros = [];
          opcionesPlataformas = [];
          tipoOpcionesCargadas = null;
          busquedaPlataformas = '';
          mensajeError = '';
          guardarBorrador();
        }
        dibujarPaso();
      });
      opciones.append(opcion);
    }

    contenido.replaceChildren(titulo, descripcion, opciones);
    ayuda.textContent = 'Elegid una opción para continuar.';
  }

  function dibujarContenidoGeneros() {
    const titulo = document.createElement('h2');
    titulo.id = 'titulo-paso';
    titulo.tabIndex = -1;
    titulo.textContent = '¿Qué géneros os gustan?';
    const descripcion = document.createElement('p');
    descripcion.className = 'detalle';
    descripcion.textContent = 'Podéis seleccionar varios. Buscaremos opciones de géneros que os gusten a los dos.';
    const lista = dibujarOpcionesGeneros('generos');
    contenido.replaceChildren(titulo, descripcion, lista);
    ayuda.textContent = preferencias.generos.length === 0
      ? 'Seleccionad al menos un género para continuar.'
      : `${preferencias.generos.length} ${preferencias.generos.length === 1 ? 'género seleccionado' : 'géneros seleccionados'}.`;
  }

  function dibujarContenidoExclusion() {
    const titulo = document.createElement('h2');
    titulo.id = 'titulo-paso';
    titulo.tabIndex = -1;
    titulo.textContent = '¿Qué preferís evitar?';
    const descripcion = document.createElement('p');
    descripcion.className = 'detalle';
    descripcion.textContent = 'Algunos títulos mezclan géneros. Si excluís uno, también descartaremos los que lo combinen con otro que os guste.';
    const lista = dibujarOpcionesGeneros('generosExcluidos');
    contenido.replaceChildren(titulo, descripcion, lista);
    ayuda.textContent = preferencias.generosExcluidos.length === 0
      ? 'Este paso es opcional; podéis continuar sin excluir ningún género.'
      : `${preferencias.generosExcluidos.length} ${preferencias.generosExcluidos.length === 1 ? 'género excluido' : 'géneros excluidos'}.`;
  }

  function dibujarContenidoDuracion() {
    const titulo = document.createElement('h2');
    titulo.id = 'titulo-paso';
    titulo.tabIndex = -1;
    titulo.textContent = preferencias.tipo === 'movie'
      ? '¿Cuánto tiempo tenéis?'
      : '¿Cuánto debería durar cada episodio?';
    const descripcion = document.createElement('p');
    descripcion.className = 'detalle';
    descripcion.textContent = preferencias.tipo === 'movie'
      ? 'Elegid la duración máxima de la película.'
      : 'Elegid la duración máxima por episodio.';
    const opciones = document.createElement('div');
    opciones.className = 'opciones-duracion';
    for (const opcion of DURACIONES[preferencias.tipo]) {
      opciones.append(crearChip(
        opcion.texto,
        preferencias.duracionMax === opcion.valor,
        () => {
          preferencias.duracionMax = opcion.valor;
          guardarBorrador();
          dibujarPaso();
        },
        { focusKey: `duracion-${opcion.valor}` }
      ));
    }
    contenido.replaceChildren(titulo, descripcion, opciones);
    ayuda.textContent = preferencias.duracionMax === null
      ? 'Seleccionad una duración para continuar.'
      : `Duración seleccionada: ${DURACIONES[preferencias.tipo].find((opcion) => opcion.valor === preferencias.duracionMax)?.texto}.`;
  }

  function dibujarContenidoPlataformas() {
    const titulo = document.createElement('h2');
    titulo.id = 'titulo-paso';
    titulo.tabIndex = -1;
    titulo.textContent = '¿Qué plataformas compartís?';
    const descripcion = document.createElement('p');
    descripcion.className = 'detalle';
    descripcion.textContent = 'Elegid solo los servicios a los que ambos tenéis acceso.';
    if (opcionesPlataformas.length === 0) {
      descripcion.textContent = 'TMDB no devuelve plataformas disponibles para este contenido en España. La búsqueda continuará sin filtro de plataforma.';
      contenido.replaceChildren(titulo, descripcion);
      ayuda.textContent = 'Podéis continuar sin seleccionar plataformas.';
      return;
    }
    const buscador = document.createElement('input');
    buscador.type = 'search';
    buscador.className = 'buscar-plataforma';
    buscador.placeholder = 'Buscar plataforma';
    buscador.setAttribute('aria-label', 'Buscar plataforma');
    buscador.value = busquedaPlataformas;
    const lista = document.createElement('div');
    lista.className = 'lista lista-plataformas';
    lista.setAttribute('aria-label', 'Plataformas disponibles');
    for (const plataforma of opcionesPlataformas) {
      nombres.plataformas[plataforma.id] = plataforma.nombre;
      const opcion = crearChip(
        plataforma.nombre,
        preferencias.plataformas.includes(plataforma.id),
        () => {
          preferencias.plataformas = alternarValor(preferencias.plataformas, plataforma.id);
          guardarBorrador();
          dibujarPaso();
        },
        { focusKey: `plataforma-${plataforma.id}` }
      );
      opcion.dataset.nombre = plataforma.nombre.toLowerCase();
      opcion.hidden = !opcion.dataset.nombre.includes(busquedaPlataformas.trim().toLowerCase());
      lista.append(opcion);
    }
    buscador.addEventListener('input', () => {
      busquedaPlataformas = buscador.value;
      const consulta = busquedaPlataformas.trim().toLowerCase();
      for (const opcion of lista.children) {
        opcion.hidden = !opcion.dataset.nombre.includes(consulta);
      }
    });
    contenido.replaceChildren(titulo, descripcion, buscador, lista);
    ayuda.textContent = preferencias.plataformas.length === 0
      ? 'Seleccionad al menos una plataforma para continuar.'
      : `${preferencias.plataformas.length} ${preferencias.plataformas.length === 1 ? 'plataforma seleccionada' : 'plataformas seleccionadas'}.`;
  }

  async function cargarOpciones() {
    if (tipoOpcionesCargadas === preferencias.tipo) return true;
    cargando = true;
    mensajeError = '';
    dibujarPaso();

    try {
      const [generos, plataformas] = await Promise.all([
        api.generos(preferencias.tipo),
        api.plataformas(preferencias.tipo),
      ]);
      opcionesGeneros = generos.map((genero) => ({ ...genero, id: Number(genero.id) }));
      opcionesPlataformas = plataformas.map((plataforma) => ({
        ...plataforma,
        id: Number(plataforma.id),
      }));
      if (opcionesGeneros.length === 0) {
        throw new Error('No se encontraron géneros para este tipo de contenido.');
      }
      tipoOpcionesCargadas = preferencias.tipo;
      const idsGeneros = new Set(opcionesGeneros.map((genero) => genero.id));
      const idsPlataformas = new Set(opcionesPlataformas.map((plataforma) => plataforma.id));
      preferencias.generos = preferencias.generos.filter((id) => idsGeneros.has(id));
      preferencias.generosExcluidos = preferencias.generosExcluidos.filter((id) => idsGeneros.has(id));
      preferencias.plataformas = preferencias.plataformas.filter((id) => idsPlataformas.has(id));
      if (!DURACIONES[preferencias.tipo].some((opcion) => opcion.valor === preferencias.duracionMax)) {
        preferencias.duracionMax = null;
      }
      opcionesGeneros.forEach((genero) => {
        nombres.generos[genero.id] = genero.name;
      });
      opcionesPlataformas.forEach((plataforma) => {
        nombres.plataformas[plataforma.id] = plataforma.nombre;
      });
      guardarBorrador();
      return true;
    } catch (errorCarga) {
      mensajeError = errorCarga.message;
      return false;
    } finally {
      cargando = false;
    }
  }

  async function avanzar() {
    mensajeError = '';
    if (paso === 0) {
      if (!preferencias.tipo) {
        dibujarPaso();
        return;
      }
      const cargadas = await cargarOpciones();
      if (!cargadas) {
        dibujarPaso({ conservarFoco: false });
        return;
      }
    } else if (paso === 1 && preferencias.generos.length === 0) {
      mensajeError = 'Seleccionad al menos un género que os guste.';
      dibujarPaso();
      return;
    } else if (paso === 3 && preferencias.duracionMax === null) {
      mensajeError = 'Seleccionad una duración para continuar.';
      dibujarPaso();
      return;
    } else if (pasos[paso] === 'Plataformas'
      && opcionesPlataformas.length > 0
      && preferencias.plataformas.length === 0) {
      mensajeError = 'Seleccionad al menos una plataforma para continuar.';
      dibujarPaso();
      return;
    }

    if (pasos[paso] === 'Resumen') {
      await enviarPreferencias();
      return;
    }
    paso++;
    dibujarPaso({ conservarFoco: false });
    contenido.querySelector('#titulo-paso')?.focus();
    sondearPlataformasAnfitrion();
  }

  async function enviarPreferencias() {
    cancelarSondeoPlataformas();
    guardando = true;
    mensajeError = '';
    dibujarPaso({ conservarFoco: false });
    const payload = {
      tipo: preferencias.tipo,
      generos: [...preferencias.generos],
      generosExcluidos: [...preferencias.generosExcluidos],
      duracionMax: preferencias.duracionMax,
      plataformas: [...preferencias.plataformas],
    };

    try {
      await api.guardarPreferencias(payload);
      const errorBorrado = borrarBorradorPreferencias(sesion);
      if (errorBorrado) {
        console.error('No se pudo borrar el borrador de preferencias enviado.', errorBorrado);
      }
      alCambiar();
    } catch (errorEnvio) {
      guardando = false;
      mensajeError = errorEnvio.message;
      dibujarPaso({ conservarFoco: false });
    }
  }

  volver.addEventListener('click', () => {
    if (guardando || cargando) return;
    cancelarSondeoPlataformas();
    if (pasos[paso] === 'Resumen') {
      paso--;
    } else if (paso > 0) {
      paso--;
    }
    mensajeError = '';
    dibujarPaso({ conservarFoco: false });
    contenido.querySelector('#titulo-paso')?.focus();
  });

  cambiar.addEventListener('click', () => {
    if (guardando || cargando) return;
    cancelarSondeoPlataformas();
    paso = 0;
    mensajeError = '';
    dibujarPaso({ conservarFoco: false });
    contenido.querySelector('#titulo-paso')?.focus();
  });

  continuar.addEventListener('click', avanzar);
  dibujarPaso({ conservarFoco: false });
}
