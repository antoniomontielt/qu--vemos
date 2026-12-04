import { obtenerSesion } from './sesion.js';

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

async function peticion(metodo, ruta, cuerpo) {
  const sesion = obtenerSesion();
  const cabeceras = {};
  if (cuerpo) cabeceras['Content-Type'] = 'application/json';
  if (sesion) cabeceras.Authorization = `Bearer ${sesion.token}`;

  const respuesta = await fetch(`${API_BASE_URL}/api${ruta}`, {
    method: metodo,
    headers: cabeceras,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });

  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const error = new Error(datos?.error ?? 'Algo ha ido mal');
    error.estado = respuesta.status;
    throw error;
  }
  return datos;
}

const partida = (ruta) => `/partidas/${obtenerSesion().codigo}${ruta}`;

export const api = {
  crearPartida: () => peticion('POST', '/partidas'),
  unirse: (codigo) => peticion('POST', `/partidas/${codigo}/unirse`),
  estado: () => peticion('GET', partida('/estado')),
  guardarPreferencias: (prefs) => peticion('PUT', partida('/preferencias'), prefs),
  tarjetas: () => peticion('GET', partida('/tarjetas')),
  votar: (tarjetaId, voto) => peticion('POST', partida('/votos'), { tarjetaId, voto }),
  ampliar: () => peticion('POST', partida('/ampliar')),
  continuar: () => peticion('POST', partida('/continuar')),
  finalistas: () => peticion('GET', partida('/finalistas')),
  enviarRanking: (orden) => peticion('PUT', partida('/ranking'), { orden }),
  resultado: () => peticion('GET', partida('/resultado')),
  generos: (tipo) => peticion('GET', `/generos?tipo=${tipo}`),
  plataformas: (tipo) => peticion('GET', `/plataformas?tipo=${tipo}`),
};