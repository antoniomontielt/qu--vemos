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

## Despliegue en Vercel y Railway

- Despliega `client/` en Vercel y configura `VITE_API_URL` con la URL pública de la API, por ejemplo `https://mi-api.up.railway.app`.
- Despliega `server/` como servicio Node en Railway con `npm start`.
- En Railway configura `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME` con las referencias del servicio MySQL, además de `TMDB_TOKEN`.
- Configura `CLIENT_ORIGINS` en Railway con el origen exacto de la web de Vercel, por ejemplo `https://mi-app.vercel.app`. Se pueden separar varios orígenes con comas.

La base indicada en `DB_NAME` debe llamarse `cine_en_pareja`, porque `schema.sql` selecciona ese nombre. Ejecuta el esquema una sola vez sobre una base vacía.

`VITE_API_URL` es pública y forma parte del cliente compilado; no pongas secretos en ella. Las credenciales y el token de TMDB deben existir únicamente en las variables privadas de Railway.
