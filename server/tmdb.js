const BASE_URL = "https://api.themoviedb.org/3";

export async function tmdbGet(ruta, params = {}) {
    const url = new URL(BASE_URL + ruta);
    url.search = new URLSearchParams({language: "es-ES", ...params}).toString();

    const respuesta = await fetch(url, {
        headers: {
            Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
            accept: "application/json"
        },
    });
    
    if (!respuesta.ok) {
        throw new Error(`TMDB respondió con estado ${respuesta.status} para ${url}`);
    }

    return respuesta.json();
}