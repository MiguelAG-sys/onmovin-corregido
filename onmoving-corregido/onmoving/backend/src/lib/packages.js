// Reglas de negocio y vistas de paquetes (confidencialidad por rol)
const { validateRut, normalizeRut } = require('./rut');

const STATUSES = ['PENDING', 'RECEIVED', 'IN_WAREHOUSE', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED'];

const STANDARD_MAX_KG = 22;
const XL_MIN_VOLUME_CM3 = 100000; // PENDIENTE: definir el umbral real de volumen

// Qué estados puede asignar cada rol (ADMIN puede todos)
const ROLE_STATUSES = {
  WAREHOUSE: ['RECEIVED', 'IN_WAREHOUSE', 'OUT_FOR_DELIVERY', 'RETURNED'],
  DRIVER: ['OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED']
};

// Transiciones válidas para WAREHOUSE y DRIVER
const TRANSITIONS = {
  PENDING: ['RECEIVED', 'IN_WAREHOUSE'],
  RECEIVED: ['IN_WAREHOUSE'],
  IN_WAREHOUSE: ['OUT_FOR_DELIVERY', 'RETURNED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  FAILED: ['OUT_FOR_DELIVERY', 'IN_WAREHOUSE', 'RETURNED'],
  DELIVERED: [],
  RETURNED: []
};

function classify({ weight, length, width, height }) {
  if (weight > STANDARD_MAX_KG) return 'XL';
  if (length && width && height && length * width * height > XL_MIN_VOLUME_CM3) return 'XL';
  return 'STANDARD';
}

function canTransition(role, from, to) {
  if (from === to) return { ok: false, status: 400, error: `El paquete ya está en estado ${from}` };
  if (role === 'ADMIN') return { ok: true };
  if (!ROLE_STATUSES[role] || !ROLE_STATUSES[role].includes(to)) {
    return { ok: false, status: 403, error: 'Tu rol no puede asignar ese estado' };
  }
  if (!TRANSITIONS[from] || !TRANSITIONS[from].includes(to)) {
    return { ok: false, status: 400, error: `Transición no permitida: ${from} → ${to}` };
  }
  return { ok: true };
}

const DRIVER_FIELDS = ['id', 'trackingNumber', 'recipientName', 'recipientPhone', 'recipientAddress', 'status', 'type', 'routeId'];

// Vista del paquete según rol: el chofer nunca ve contenido ni RUT; el cliente no ve la descripción
function serializePackage(pkg, role) {
  if (!pkg) return pkg;
  if (role === 'ADMIN' || role === 'WAREHOUSE') return pkg;
  if (role === 'DRIVER') {
    const out = {};
    for (const k of DRIVER_FIELDS) out[k] = pkg[k];
    return out;
  }
  // eslint-disable-next-line no-unused-vars
  const { description, ...rest } = pkg;
  return rest;
}

function maskName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

// Vista pública del tracking: sin teléfono, RUT, dirección, firma, foto ni coordenadas
function publicTracking(pkg) {
  return {
    trackingNumber: pkg.trackingNumber,
    recipientName: maskName(pkg.recipientName),
    status: pkg.status,
    createdAt: pkg.createdAt,
    deliveredAt: pkg.deliveredAt || null,
    events: (pkg.events || []).map((e) => ({
      id: e.id,
      status: e.status,
      message: e.message,
      createdAt: e.createdAt
    }))
  };
}

function str(v) {
  return v === undefined || v === null ? '' : String(v).trim();
}

function optNum(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

// Valida y normaliza los datos de un paquete (formulario o fila de Excel). Devuelve { data } o { errors }
function buildPackageData(raw) {
  const errors = [];
  const recipientName = str(raw.recipientName ?? raw.nombre);
  const recipientPhone = str(raw.recipientPhone ?? raw.telefono);
  const recipientAddress = str(raw.recipientAddress ?? raw.direccion);
  const rutRaw = str(raw.recipientRut ?? raw.rut);
  const weight = optNum(raw.weight ?? raw.peso);
  const length = optNum(raw.length ?? raw.largo);
  const width = optNum(raw.width ?? raw.ancho);
  const height = optNum(raw.height ?? raw.alto);
  const description = str(raw.description ?? raw.descripcion);
  const notes = str(raw.notes ?? raw.notas);

  if (!recipientName) errors.push('Nombre del destinatario requerido');
  if (!recipientPhone) errors.push('Teléfono del destinatario requerido');
  if (!recipientAddress) errors.push('Dirección requerida');
  if (recipientName.length > 120 || recipientAddress.length > 250 || recipientPhone.length > 30) {
    errors.push('Nombre, teléfono o dirección exceden el largo permitido');
  }
  if (weight === null || Number.isNaN(weight) || weight <= 0 || weight > 1000) {
    errors.push('Peso inválido (debe ser mayor a 0 y hasta 1000 kg)');
  }
  for (const [label, v] of [['largo', length], ['ancho', width], ['alto', height]]) {
    if (Number.isNaN(v) || (v !== null && v <= 0)) errors.push(`Medida inválida: ${label}`);
  }
  if (rutRaw && !validateRut(rutRaw)) errors.push('RUT del destinatario inválido');
  if (description.length > 1000 || notes.length > 500) errors.push('Descripción o notas demasiado largas');

  if (errors.length) return { errors };

  return {
    data: {
      recipientName,
      recipientPhone,
      recipientAddress,
      recipientRut: rutRaw ? normalizeRut(rutRaw) : null,
      weight,
      length,
      width,
      height,
      description: description || null,
      notes: notes || null,
      type: classify({ weight, length, width, height })
    }
  };
}

module.exports = {
  STATUSES,
  classify,
  canTransition,
  serializePackage,
  publicTracking,
  maskName,
  buildPackageData
};
