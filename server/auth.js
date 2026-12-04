import { pool } from './db.js';

export async function autenticar(req, res, next) {
  const cabecera = req.get('Authorization') || '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Falta el token' });
  }

  try {
    const [filas] = await pool.query(
      `SELECT j.id, j.numero, j.partida_id, p.codigo, p.estado
       FROM jugadores j
       JOIN partidas p ON p.id = j.partida_id
       WHERE j.token = ? AND p.codigo = ?`,
      [token, req.params.codigo.toUpperCase()]
    );

    if (filas.length === 0) {
      return res.status(401).json({ error: 'Token no válido para esta partida' });
    }

    req.jugador = filas[0];
    next();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al comprobar el jugador' });
  }
}