import { describe, expect, it } from 'vitest';
import { imageSrc } from 'src/libs/utils/image.utils';

describe('imageSrc', () => {
  it('una foto guardada por su nombre se pide al proceso principal', () => {
    expect(imageSrc('4a7a7e47.jpg')).toBe('taller-imagen://imagenes/4a7a7e47.jpg');
    expect(imageSrc('foto de mamá.png')).toBe('taller-imagen://imagenes/foto%20de%20mam%C3%A1.png');
  });

  it('una ruta completa de las versiones antiguas se muestra desde esa ruta', () => {
    expect(imageSrc('D:/Workspace/epoxy/data/images/x.jpg')).toBe('file:///D:/Workspace/epoxy/data/images/x.jpg');
    expect(imageSrc('C:\\Users\\Ana\\x.jpg')).toBe('file:///C:/Users/Ana/x.jpg');
  });

  it('sin foto no hay dirección, y una dirección ya hecha se queda igual', () => {
    expect(imageSrc(undefined)).toBe('');
    expect(imageSrc('')).toBe('');
    expect(imageSrc('taller-imagen://imagenes/a.jpg')).toBe('taller-imagen://imagenes/a.jpg');
  });
});
