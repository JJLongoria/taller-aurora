# 0006. Cómo se calculan el stock, los precios de los materiales y las unidades vendidas

- **Fecha:** 2026-12-18
- **Estado:** aceptada. Desde la Fase 2 sí hay registro de movimientos del almacén ([0007](0007-sqlite-como-almacen-de-documentos.md)); el stock se sigue calculando por incrementos, como aquí.

## Contexto

Cada pantalla sumaba y restaba stock, precios y unidades vendidas a su manera (L1–L5, L9, L11). Al editar o borrar, casi nunca se deshacía lo anterior, así que los números se iban descuadrando con el uso.

Hay una limitación: la app **no guarda un registro de movimientos**. La producción solo resta stock y suma «unidades producidas», y el stock también se puede corregir a mano en la ficha del material. Por eso no todo se puede recalcular desde el historial.

## Decisión

Las reglas están en el núcleo de dominio (`src/libs/domain/`, probado en `tests/unit/domain/`). Solo `OperationsService` (`src/app/services/operations.service.ts`) las aplica a los datos; las pantallas no tocan estos campos directamente.

| Dato | Cómo se calcula |
|---|---|
| **Unidades vendidas** de cada variante | Se **recalculan siempre desde cero**: todas las ventas más los encargos pagados. Nunca se suman ni se restan. También se recalculan al arrancar, lo que corrige los datos de la versión antigua. |
| **Precio mínimo y máximo** de un material | Se recalculan con todas sus compras que «actualizan precios»: el más barato y el más caro pagados. Solo se recalculan al crear, editar o borrar una compra que actualiza precios. Si no queda ninguna, se conservan los precios que hubiera (por ejemplo, escritos a mano). |
| **Stock** de un material | Por incrementos, porque no hay historial. Una compra aplica la **diferencia** entre antes y después: al crearla suma, al editarla ajusta y al borrarla resta. La producción resta. **Nunca baja de 0**: si falta, se avisa antes y se queda en 0. |
| **Unidades producidas** y **usos de herramientas** | Por incrementos, al registrar producción. |

Además:

- Las compras antiguas no guardaban si actualizaban el stock (L1), así que **nunca sumaron nada**. Se tratan como «no actualiza cantidad»: borrarlas o editarlas no resta lo que nunca sumaron.
- Al entregar un encargo se puede registrar la producción de sus piezas. El encargo guarda `productionRegistered` para no descontarla dos veces.
- El coste de una variante usa el precio **más alto** pagado por cada material (prudente). Si la variante lleva un material o una herramienta borrados, se avisa, porque su coste saldría más barato de lo real.
- El % de imprevistos y el multiplicador del PVP están en «Ajustes» (`settings.json`). Por defecto son 10 % y ×3.
- Los cambios se escriben sobre los mismos objetos que tienen abiertos las pantallas, no sobre copias. Si no, una pantalla abierta podría guardar después su copia antigua encima.

## Alternativas descartadas

- **Seguir sumando y restando en cada pantalla:** era el origen de los descuadres.
- **Recalcular también el stock desde el historial:** haría falta un registro de movimientos (compras, producción, ajustes a mano). Tiene más sentido con SQLite (Fase 2), donde puede ser una tabla `movimientos`.
- **Precio mínimo y máximo por incrementos:** no se puede deshacer al borrar una compra.

## Consecuencias

- Crear, editar o borrar compras, ventas y encargos deja los números cuadrados, y está probado.
- Si se corrige a mano el precio de un material que tiene compras, la próxima compra de ese material que actualice precios lo vuelve a calcular desde las compras.
- Si se borra una compra cuyo material ya se gastó, el stock se queda en 0, no en negativo.
- La primera vez que se abra esta versión, `products.json` puede cambiar porque se cuadran las unidades vendidas. Antes se hace la copia automática de arranque.
- Al pasar a SQLite (Fase 2), estas reglas se mueven tal cual al proceso principal, dentro de una transacción.
