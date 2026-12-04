import { pool } from './db.js';

const CADA_HORA = 60 * 60 * 1000;

export async function borrarPartidasCaducadas() {
  const [resultado] = await pool.query(
    'DELETE FROM partidas WHERE actualizada_en < NOW() - INTERVAL 1 DAY'
  );
  if (resultado.affectedRows > 0) {
    console.log(`Partidas caducadas borradas: ${resultado.affectedRows}`);
  }
}

export function programarLimpieza() {
  const ejecutar = () => borrarPartidasCaducadas().catch((error) => console.error(error));
  ejecutar();
  setInterval(ejecutar, CADA_HORA);
}