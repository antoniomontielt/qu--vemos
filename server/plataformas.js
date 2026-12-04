export function filtrarProveedoresPorRegion(proveedores, region) {
    return proveedores.filter((proveedor) =>
        Object.prototype.hasOwnProperty.call(proveedor.display_priorities ?? {}, region)
    );
}
