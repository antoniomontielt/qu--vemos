export function ordenarProveedoresPorRegion(proveedores, region) {
    return [...proveedores].sort((a, b) => {
        const prioridadA = a.display_priorities?.[region] ?? Number.MAX_SAFE_INTEGER;
        const prioridadB = b.display_priorities?.[region] ?? Number.MAX_SAFE_INTEGER;
        return prioridadA - prioridadB
            || a.provider_name.localeCompare(b.provider_name, 'es');
    });
}

export function filtrarProveedoresPorRegion(proveedores, region) {
    const disponibles = proveedores.filter((proveedor) =>
        Object.prototype.hasOwnProperty.call(proveedor.display_priorities ?? {}, region)
    );
    return ordenarProveedoresPorRegion(disponibles, region);
}
