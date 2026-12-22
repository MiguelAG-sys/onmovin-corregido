// Pruebas de lógica de la API con Prisma SIMULADO en memoria (no necesitan base de datos).
// Verifican roles, confidencialidad, transiciones de estado, carga masiva y validaciones.
// Ejecutar: npm test
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.DATABASE_URL = 'postgresql://fake';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// ---------- Prisma falso ----------
const db = { users: [], packages: [], events: [], routes: [] };
let seq = 0;
const nid = (p) => `${p}${++seq}`;

const fakePrisma = {
  user: {
    create: async ({ data, select }) => {
      if (db.users.some((u) => u.email === data.email || (data.rut && u.rut === data.rut))) {
        throw Object.assign(new Error('dup'), { code: 'P2002' });
      }
      const u = { id: nid('u'), createdAt: new Date(), ...data };
      db.users.push(u);
      if (select) return Object.fromEntries(Object.keys(select).map((k) => [k, u[k]])); // Prisma respeta select
      return u;
    },
    findUnique: async ({ where }) => db.users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) || null,
    findMany: async () => db.users
  },
  package: {
    create: async ({ data }) => {
      const { events, ...rest } = data;
      const p = { id: nid('p'), status: 'PENDING', createdAt: new Date(), updatedAt: new Date(), deliveredAt: null, routeId: null, ...rest };
      db.packages.push(p);
      if (events?.create) db.events.push({ id: nid('e'), packageId: p.id, createdAt: new Date(), ...events.create });
      return { ...p };
    },
    findUnique: async ({ where, include }) => {
      const p = db.packages.find((x) => (where.id ? x.id === where.id : x.trackingNumber === where.trackingNumber));
      if (!p) return null;
      const out = { ...p };
      if (include?.events) out.events = db.events.filter((e) => e.packageId === p.id);
      if (include?.route) out.route = db.routes.find((r) => r.id === p.routeId) || null;
      return out;
    },
    findMany: async ({ where } = {}) => db.packages.filter((p) => !where || Object.entries(where).every(([k, v]) => p[k] === v)).map((p) => ({ ...p })),
    update: async ({ where, data }) => {
      const p = db.packages.find((x) => x.id === where.id);
      Object.assign(p, data);
      return { ...p };
    },
    count: async () => db.packages.length
  },
  packageEvent: {
    create: async ({ data }) => {
      const e = { id: nid('e'), createdAt: new Date(), ...data };
      db.events.push(e);
      return e;
    }
  },
  route: {
    findUnique: async ({ where }) => db.routes.find((r) => r.id === where.id) || null,
    update: async ({ where, data }) => Object.assign(db.routes.find((r) => r.id === where.id), data)
  },
  $transaction: async (ops) => Promise.all(ops),
  $disconnect: async () => {}
};

const prismaPath = require.resolve(path.join(__dirname, '../src/lib/prisma.js'));
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

const { server } = require('../src/index.js');
const { validateRut, normalizeRut } = require('../src/lib/rut');
const { classify, maskName } = require('../src/lib/packages');

let base;
const tokenFor = (user) => jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET);

async function api(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + url, { method, headers, body: payload });
  let json = null;
  try { json = await res.json(); } catch (e) { /* sin cuerpo */ }
  return { status: res.status, body: json };
}

let admin, warehouse, driver, otherDriver, client, route, pkgOnRoute, pkgFree;

test.before(async () => {
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const hash = await bcrypt.hash('demo12345', 4);
  const mk = (role, email) => fakePrisma.user.create({ data: { email, password: hash, name: role, role } });
  admin = await mk('ADMIN', 'a@t.cl');
  warehouse = await mk('WAREHOUSE', 'w@t.cl');
  driver = await mk('DRIVER', 'd@t.cl');
  otherDriver = await mk('DRIVER', 'd2@t.cl');
  client = await mk('CLIENT', 'c@t.cl');
  route = { id: 'r1', driverId: driver.id, status: 'PENDING' };
  db.routes.push(route);
  pkgOnRoute = await fakePrisma.package.create({
    data: {
      trackingNumber: 'OMTEST1', senderId: client.id, recipientName: 'Juan Pérez Soto', recipientPhone: '+56911112222',
      recipientAddress: 'Calle Falsa 123', recipientRut: '12345678-5', weight: 5, type: 'STANDARD',
      description: 'SECRETO', status: 'OUT_FOR_DELIVERY', routeId: 'r1', events: { create: { status: 'PENDING', message: 'ok', lat: -33.4, lng: -70.6 } }
    }
  });
  pkgFree = await fakePrisma.package.create({
    data: { trackingNumber: 'OMTEST2', senderId: client.id, recipientName: 'Ana Díaz', recipientPhone: '1', recipientAddress: 'X 1', weight: 1, type: 'STANDARD', description: 'SECRETO', status: 'PENDING' }
  });
});

test.after(() => server.close());

// ---------- utilidades ----------
test('RUT Módulo 11', () => {
  assert.equal(validateRut('12.345.678-5'), true);
  assert.equal(validateRut('11111111-1'), true);
  assert.equal(validateRut('12345678-9'), false);
  assert.equal(validateRut('abc'), false);
  assert.equal(normalizeRut('12.345.678-5'), '12345678-5');
});

test('Clasificación STANDARD / XL', () => {
  assert.equal(classify({ weight: 22 }), 'STANDARD');
  assert.equal(classify({ weight: 22.1 }), 'XL');
  assert.equal(maskName('Juan Pérez Soto'), 'Juan P.');
});

// ---------- autenticación ----------
test('Registro público NUNCA crea ADMIN', async () => {
  const r = await api('POST', '/api/auth/register', { body: { email: 'Hack@T.cl', password: 'password123', name: 'Hacker', role: 'ADMIN' } });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.role, 'CLIENT');
  assert.equal(fakePrisma.user.findUnique && db.users.find((u) => u.email === 'hack@t.cl').role, 'CLIENT');
});

test('Registro valida email, contraseña y RUT, y detecta duplicados', async () => {
  assert.equal((await api('POST', '/api/auth/register', { body: { email: 'x', password: 'password123', name: 'Xx' } })).status, 400);
  assert.equal((await api('POST', '/api/auth/register', { body: { email: 'n@t.cl', password: '123', name: 'Xx' } })).status, 400);
  assert.equal((await api('POST', '/api/auth/register', { body: { email: 'n@t.cl', password: 'password123', name: 'Xx', rut: '12345678-9' } })).status, 400);
  assert.equal((await api('POST', '/api/auth/register', { body: { email: 'hack@t.cl', password: 'password123', name: 'Dup' } })).status, 409);
});

test('Login correcto e incorrecto', async () => {
  assert.equal((await api('POST', '/api/auth/login', { body: { email: 'c@t.cl', password: 'demo12345' } })).status, 200);
  assert.equal((await api('POST', '/api/auth/login', { body: { email: 'c@t.cl', password: 'mala' } })).status, 401);
});

test('Solo ADMIN crea usuarios con rol', async () => {
  const body = { email: 'nuevo@t.cl', password: 'password123', name: 'Nuevo', role: 'DRIVER' };
  assert.equal((await api('POST', '/api/users', { token: tokenFor(client), body })).status, 403);
  const ok = await api('POST', '/api/users', { token: tokenFor(admin), body });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.role, 'DRIVER');
  assert.equal(ok.body.password, undefined);
});

// ---------- paquetes y confidencialidad ----------
test('El chofer no puede crear paquetes', async () => {
  const r = await api('POST', '/api/packages', { token: tokenFor(driver), body: { recipientName: 'A', recipientPhone: '1', recipientAddress: 'B', weight: 1 } });
  assert.equal(r.status, 403);
});

test('Cliente crea paquete: clasifica XL, valida RUT y no recibe la descripción', async () => {
  const bad = await api('POST', '/api/packages', { token: tokenFor(client), body: { recipientName: 'A', recipientPhone: '1', recipientAddress: 'B', weight: 1, recipientRut: '1-9' } });
  assert.equal(bad.status, 400);
  const ok = await api('POST', '/api/packages', {
    token: tokenFor(client),
    body: { recipientName: 'María', recipientPhone: '+56911', recipientAddress: 'Av 1', weight: 30, description: 'privado', recipientRut: '12.345.678-5' }
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.type, 'XL');
  assert.equal(ok.body.description, undefined);
  assert.match(ok.body.qrCode, /^data:image\/png/);
  assert.equal(ok.body.recipientRut, '12345678-5');
});

test('Tracking público no expone datos sensibles', async () => {
  const r = await api('GET', '/api/packages/track/OMTEST1');
  assert.equal(r.status, 200);
  assert.equal(r.body.recipientName, 'Juan P.');
  for (const k of ['description', 'recipientRut', 'recipientPhone', 'recipientAddress', 'signature', 'proofPhoto', 'deliveryLat']) {
    assert.equal(k in r.body, false, `no debe exponer ${k}`);
  }
  assert.equal('lat' in r.body.events[0], false);
  assert.equal((await api('GET', '/api/packages/track/NOEXISTE')).status, 404);
});

test('Escaneo del chofer: solo paquetes de su ruta y sin datos confidenciales', async () => {
  const ok = await api('POST', '/api/packages/scan', { token: tokenFor(driver), body: { trackingNumber: 'OMTEST1' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.package.description, undefined);
  assert.equal(ok.body.package.recipientRut, undefined);
  assert.equal(ok.body.package.recipientAddress, 'Calle Falsa 123');
  assert.equal((await api('POST', '/api/packages/scan', { token: tokenFor(otherDriver), body: { trackingNumber: 'OMTEST1' } })).status, 403);
  assert.equal((await api('POST', '/api/packages/scan', { token: tokenFor(driver), body: { trackingNumber: 'OMTEST2' } })).status, 403);
});

test('Cambio de estado: reglas por rol, transiciones y respuesta sin datos confidenciales', async () => {
  const url = `/api/packages/${pkgOnRoute.id}/status`;
  // otro chofer no puede
  assert.equal((await api('PATCH', url, { token: tokenFor(otherDriver), body: { status: 'DELIVERED', signature: 'x' } })).status, 403);
  // entrega sin prueba
  assert.equal((await api('PATCH', url, { token: tokenFor(driver), body: { status: 'DELIVERED' } })).status, 400);
  // estado inválido
  assert.equal((await api('PATCH', url, { token: tokenFor(driver), body: { status: 'INVENTADO' } })).status, 400);
  // chofer no puede marcar RECEIVED
  assert.equal((await api('PATCH', url, { token: tokenFor(driver), body: { status: 'RECEIVED' } })).status, 403);
  // entrega correcta
  const ok = await api('PATCH', url, { token: tokenFor(driver), body: { status: 'DELIVERED', signature: 'data:image/png;base64,AAA', lat: -33.4, lng: -70.6 } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.status, 'DELIVERED');
  assert.equal(ok.body.description, undefined);
  assert.equal(ok.body.recipientRut, undefined);
  assert.equal(ok.body.signature, undefined);
  // ya entregado: no se puede volver a mover (salvo admin)
  assert.equal((await api('PATCH', url, { token: tokenFor(driver), body: { status: 'FAILED', failedReason: 'x' } })).status, 400);
});

test('Bodega: lista paquetes pendientes y los recibe', async () => {
  assert.equal((await api('GET', '/api/packages', { token: tokenFor(client) })).status, 403);
  const list = await api('GET', '/api/packages?status=PENDING', { token: tokenFor(warehouse) });
  assert.equal(list.status, 200);
  assert.ok(list.body.some((p) => p.trackingNumber === 'OMTEST2' && p.description === 'SECRETO'));
  const rec = await api('PATCH', `/api/packages/${pkgFree.id}/status`, { token: tokenFor(warehouse), body: { status: 'IN_WAREHOUSE' } });
  assert.equal(rec.status, 200);
  // bodega no puede saltar a DELIVERED
  assert.equal((await api('PATCH', `/api/packages/${pkgFree.id}/status`, { token: tokenFor(warehouse), body: { status: 'DELIVERED', signature: 'x' } })).status, 403);
});

test('Carga masiva: todo o nada y valida el archivo', async () => {
  const before = db.packages.length;
  const mkForm = (csv, name = 'p.csv') => {
    const f = new FormData();
    f.append('file', new Blob([csv], { type: 'text/csv' }), name);
    return f;
  };
  const good = 'nombre,telefono,direccion,peso,rut\nAna Soto,+56911,Calle 1,3,12.345.678-5\nLuis Vega,+56922,Calle 2,25,\n';
  const ok = await api('POST', '/api/packages/bulk', { token: tokenFor(client), form: mkForm(good) });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.created, 2);
  assert.equal(ok.body.packages[1].type, 'XL');
  assert.equal(db.packages.length, before + 2);

  const bad = 'nombre,telefono,direccion,peso,rut\nAna Soto,+56911,Calle 1,3,\nSin Peso,+56922,Calle 2,,\nRut Malo,+56933,Calle 3,2,1-9\n';
  const r = await api('POST', '/api/packages/bulk', { token: tokenFor(client), form: mkForm(bad) });
  assert.equal(r.status, 400);
  assert.deepEqual(r.body.filas.map((f) => f.fila), [3, 4]);
  assert.equal(db.packages.length, before + 2, 'no debe crear nada si hay errores');

  assert.equal((await api('POST', '/api/packages/bulk', { token: tokenFor(client), form: mkForm('x', 'virus.exe') })).status, 400);
  assert.equal((await api('POST', '/api/packages/bulk', { token: tokenFor(driver), form: mkForm(good) })).status, 403);
});

// ---------- rutas ----------
test('PATCH /routes: el chofer solo cambia el estado de su ruta (no puede reasignarla)', async () => {
  const r1 = await api('PATCH', '/api/routes/r1', { token: tokenFor(driver), body: { driverId: otherDriver.id, status: 'IN_PROGRESS' } });
  assert.equal(r1.status, 200);
  assert.equal(route.driverId, driver.id);
  assert.equal(route.status, 'IN_PROGRESS');
  assert.equal((await api('PATCH', '/api/routes/r1', { token: tokenFor(otherDriver), body: { status: 'COMPLETED' } })).status, 403);
  assert.equal((await api('PATCH', '/api/routes/r1', { token: tokenFor(driver), body: { status: 'XXX' } })).status, 400);
});

test('Sin token → 401, y endpoints de admin protegidos', async () => {
  assert.equal((await api('GET', '/api/packages/my')).status, 401);
  assert.equal((await api('GET', '/api/dashboard', { token: tokenFor(client) })).status, 403);
  assert.equal((await api('GET', '/api/nada')).status, 404);
});
