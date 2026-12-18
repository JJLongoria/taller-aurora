import { formatQuantity } from './units';

/** Por qué cambió la cantidad de un material (lo apunta el proceso principal al guardar). */
export type StockMovementReason = 'inicial' | 'alta' | 'ajuste' | 'compra' | 'compra-borrada' | 'produccion' | 'encargo';

/** Un cambio en la cantidad de un material, tal como lo devuelve el canal `stockMovements`. */
export interface StockMovement {
  id: number;
  /** Fecha ISO. */
  date: string;
  materialId: string;
  materialName: string;
  /** Cuánto cambió, en la unidad del material (g, l, u, m, m²). */
  delta: number;
  /** Cantidad que quedó. */
  quantity: number;
  reason: StockMovementReason | string;
  refCollection: string | null;
  refId: string | null;
  /** Texto de lo que lo causó, por ejemplo «C-00000003» o «Pendientes · Gota azul ×2». */
  refLabel: string | null;
}

/** Qué pasó, en palabras del taller. */
export function describeStockMovement(movement: Pick<StockMovement, 'reason' | 'refLabel'>): string {
  const ref = movement.refLabel ? ` ${movement.refLabel}` : '';
  switch (movement.reason) {
    case 'inicial':
      return 'Lo que había al empezar a apuntar los movimientos';
    case 'alta':
      return 'Material nuevo';
    case 'ajuste':
      return 'Cambiado a mano';
    case 'compra':
      return `Compra${ref}`;
    case 'compra-borrada':
      return `Compra${ref} borrada`;
    case 'produccion':
      return movement.refLabel ? `Piezas hechas: ${movement.refLabel}` : 'Piezas hechas';
    case 'encargo':
      return `Encargo${ref} entregado`;
    default:
      return 'Otro cambio';
  }
}

/** «+500 gramos», «−30 gramos». */
export function formatStockDelta(delta: number, unit: string | null | undefined): string {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
  return sign + formatQuantity(Math.abs(delta), unit);
}
