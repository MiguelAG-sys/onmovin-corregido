export const STATUS_LABELS = {
  PENDING: 'Pendiente',
  RECEIVED: 'Recibido',
  IN_WAREHOUSE: 'En bodega',
  OUT_FOR_DELIVERY: 'En reparto',
  DELIVERED: 'Entregado',
  FAILED: 'Entrega fallida',
  RETURNED: 'Devuelto',
}

export const statusLabel = (s) => STATUS_LABELS[s] || s
