import { tmdbGet } from "./tmdb.js";

const IMG_BASE = 'https://image.tmdb.org/t/p/w500';

export async function buscarTitulos({
    tipo,
    generos,
    generosExcluidos,
    duracionMax,
    plataformas,
    pagina = 1,
}) {
    const params = {
        sort_by: 'vote_average.desc',
        'vote_count.gte': 300,
        page: pagina,
    };
    if (generos?.length) params.with_genres = generos.join('|');
    if (generosExcluidos?.length) params.without_genres = generosExcluidos.join('|');
    if (duracionMax) params['with_runtime.lte'] = duracionMax;
    if (plataformas?.length) {
        params.with_watch_providers = plataformas.join('|');
        params.watch_region = 'ES';
        params.with_watch_monetization_types = 'flatrate';
    }

    const datos = await tmdbGet(`/discover/${tipo}`, params);
    return datos.results.map((t) => ({
        id: t.id,
        tipo,
        titulo: t.title || t.name,
        anio: (t.release_date || t.first_air_date || '').slice(0, 4),
        sinopsis: t.overview,
        poster: t.poster_path ? IMG_BASE + t.poster_path : null,
        nota: t.vote_average,
        votos: t.vote_count,
    }));
}
