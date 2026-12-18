# El Taller de Aurora - Gestión

Aplicación de escritorio para Windows para gestionar un pequeño taller de piezas de resina, joyería y decoración: materiales, herramientas, compras, productos y sus costes, clientes, encargos y ventas. Calcula el coste de cada pieza y sugiere un precio de venta.

Está hecha con Angular 14 dentro de Electron 45. Los datos se guardan en una base de datos SQLite en la carpeta `Documentos\El Taller de Aurora\`, con copias de seguridad automáticas. Para desarrollar hace falta Node 22.12 o superior.

```bash
npm ci
npm run electron   # abrir la app
npm test           # tests unitarios
npm run test:e2e   # pruebas de extremo a extremo
npm run package    # generar la app para Windows en release/
```

La documentación del proyecto (plan, decisiones, auditoría y guía de desarrollo) está en [docs/](docs/README.md).
