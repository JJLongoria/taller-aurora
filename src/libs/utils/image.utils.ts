/** Esquema con el que el proceso principal sirve las fotos de `datos/imagenes` (ver main.js). */
export const IMAGE_SCHEME = 'taller-imagen';

/**
 * Dirección para mostrar una foto guardada.
 *
 * Desde la versión con base de datos, en los datos va solo el nombre de la foto (D7). Si todavía hay una
 * ruta completa (una foto que no estaba en la carpeta de la app), se intenta mostrar desde esa ruta.
 */
export function imageSrc(image: string | null | undefined): string {
  if (!image) {
    return '';
  }
  if (/^(taller-imagen|file|data|https?):/i.test(image)) {
    return image;
  }
  if (/[\\/]/.test(image)) {
    return 'file:///' + image.replace(/\\/g, '/').replace(/^\/+/, '');
  }
  return `${IMAGE_SCHEME}://imagenes/${encodeURIComponent(image)}`;
}
