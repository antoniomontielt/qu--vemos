# ¿Qué vemos?

Aplicación para elegir películas o series en pareja mediante preferencias y rondas de votación.

## Estructura

- `client/`: interfaz web con Vite.
- `server/`: API con Express, acceso a MySQL e integración con TMDB.
- `schema.sql`: esquema inicial de la base de datos.

El cliente y el servidor tienen dependencias y comandos independientes.

## Preparar el entorno local

1. Crea una base de datos MySQL llamada `cine_en_pareja` y ejecuta `schema.sql` una sola vez sobre ella.
2. Copia `server/.env.example` como `server/.env` y completa tus credenciales de MySQL y el token de lectura de TMDB.
3. En una terminal, instala y arranca el servidor:

   ```powershell
   Set-Location server
   npm install
   npm run dev
   ```

4. En otra terminal, instala y arranca el cliente:

   ```powershell
   Set-Location client
   npm install
   npm run dev
   ```

El cliente de Vite utiliza un proxy hacia la API local en `http://localhost:3000`.

No subas `server/.env` a Git; contiene credenciales y tokens. Comparte únicamente la plantilla `.env.example`.
