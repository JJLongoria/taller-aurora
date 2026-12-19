# El Taller de Aurora - Gestión

Aplicación de escritorio para Windows para gestionar un pequeño taller de piezas de resina, joyería y decoración: materiales, herramientas, compras, productos y sus costes, clientes, encargos y ventas. Calcula el coste de cada pieza y sugiere un precio de venta.

Está hecha con Angular 22 dentro de Electron 45. Los datos se guardan en una base de datos SQLite en la carpeta `Documentos\El Taller de Aurora\`, con copias de seguridad automáticas. Se instala con un instalador de un clic y se actualiza sola desde GitHub Releases. Para desarrollar hace falta Node 22.22.3 o superior (o 24.15 o superior).

```bash
npm ci
npm run electron       # abrir la app
npm test               # tests unitarios
npm run test:e2e       # pruebas de extremo a extremo
npm run package        # instalador de Windows en release/
npm run test:paquete   # instalador + pruebas de la app empaquetada
```

Cada pull request contra `main` pasa todas las pruebas en GitHub Actions. Cada cambio que llega a `main` se prueba y, si pasa, se publica solo como versión nueva en GitHub Releases, y la app instalada se actualiza sola.

La documentación del proyecto (plan, decisiones, auditoría y guía de desarrollo) está en [docs/](docs/README.md).
