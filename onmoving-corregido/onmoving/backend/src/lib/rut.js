// Validación y normalización de RUT chileno (Módulo 11)
function cleanRut(rut) {
  return String(rut ?? '').replace(/[.\s-]/g, '').toUpperCase();
}

function validateRut(rut) {
  const c = cleanRut(rut);
  if (!/^\d{7,8}[0-9K]$/.test(c)) return false;
  const body = c.slice(0, -1);
  const dv = c.slice(-1);
  let sum = 0;
  let mul = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const r = 11 - (sum % 11);
  const expected = r === 11 ? '0' : r === 10 ? 'K' : String(r);
  return dv === expected;
}

// Formato de almacenamiento: 12345678-5 (sin puntos)
function normalizeRut(rut) {
  const c = cleanRut(rut);
  return `${c.slice(0, -1)}-${c.slice(-1)}`;
}

module.exports = { cleanRut, validateRut, normalizeRut };
