const crypto = require('crypto');
const express = require('express');
const QRCode = require('qrcode');
const XLSX = require('xlsx');
const multer = require('multer');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const roles = require('../middleware/roles');
const wrap = require('../lib/async');
const { STATUSES, canTransition, serializePackage, publicTracking, buildPackageData } = require('../lib/packages');

const router = express.Router();

const TRACKING_BASE_URL = process.env.TRACKING_BASE_URL || 'https://onmoving.cl/track';
const MAX_BULK_ROWS = 500;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (/\.(xlsx|xls|csv)$/i.test(file.originalname)) return cb(null, true);
    const err = new Error('Solo se permiten archivos .xlsx, .xls o .csv');
    err.status = 400;
    cb(err);
  }
});

function generateTracking() {
  return 'OM' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
}

async function buildCreateArgs(data, senderId, eventMessage) {
  const trackingNumber = generateTracking();
  const qrCode = await QRCode.toDataURL(`${TRACKING_BASE_URL}/${trackingNumber}`);
  return {
    data: {
      ...data,
      trackingNumber,
      senderId,
      qrCode,
      events: { create: { status: 'PENDING', message: eventMessage } }
    }
  };
}

const toCoord = (v, max) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
};

// Crear paquete individual (cliente, bodega, admin)
router.post('/', auth, roles(['CLIENT', 'WAREHOUSE', 'ADMIN']), wrap(async (req, res) => {
  const { data, errors } = buildPackageData(req.body || {});
  if (errors) return res.status(400).json({ error: errors.join('. ') });
  const pkg = await prisma.package.create(await buildCreateArgs(data, req.user.id, 'Paquete registrado'));
  res.status(201).json(serializePackage(pkg, req.user.role));
}));

// Carga masiva Excel/CSV: todo o nada (si una fila falla no se crea ninguna)
router.post('/bulk', auth, roles(['CLIENT', 'WAREHOUSE', 'ADMIN']), upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Archivo requerido' });

  let rows;
  try {
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
  } catch (e) {
    return res.status(400).json({ error: 'No se pudo leer el archivo' });
  }
  if (rows.length === 0) return res.status(400).json({ error: 'El archivo no tiene filas' });
  if (rows.length > MAX_BULK_ROWS) return res.status(400).json({ error: `Máximo ${MAX_BULK_ROWS} filas por carga` });

  const valid = [];
  const rowErrors = [];
  rows.forEach((row, i) => {
    const { data, errors } = buildPackageData(row);
    if (errors) rowErrors.push({ fila: i + 2, errores: errors }); // +2: encabezado + base 1
    else valid.push(data);
  });
  if (rowErrors.length) {
    return res.status(400).json({ error: 'El archivo tiene filas con errores. No se creó ningún paquete.', filas: rowErrors.slice(0, 50) });
  }

  const args = await Promise.all(valid.map((d) => buildCreateArgs(d, req.user.id, 'Carga masiva')));
  const created = await prisma.$transaction(args.map((a) => prisma.package.create(a)));
  res.status(201).json({ created: created.length, packages: created.map((p) => serializePackage(p, req.user.role)) });
}));

// Listado general para operación (bodega/admin). ?status=PENDING opcional
router.get('/', auth, roles(['WAREHOUSE', 'ADMIN']), wrap(async (req, res) => {
  const where = STATUSES.includes(req.query.status) ? { status: req.query.status } : undefined;
  const packages = await prisma.package.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 });
  res.json(packages);
}));

// Mis paquetes (los que yo envié)
router.get('/my', auth, wrap(async (req, res) => {
  const packages = await prisma.package.findMany({
    where: { senderId: req.user.id },
    include: { events: { orderBy: { createdAt: 'desc' }, take: 5 } },
    orderBy: { createdAt: 'desc' }
  });
  res.json(packages.map((p) => serializePackage(p, req.user.role)));
}));

// Tracking público: solo información no sensible
router.get('/track/:tracking', wrap(async (req, res) => {
  const pkg = await prisma.package.findUnique({
    where: { trackingNumber: req.params.tracking },
    include: { events: { orderBy: { createdAt: 'asc' } } }
  });
  if (!pkg) return res.status(404).json({ error: 'No encontrado' });
  res.json(publicTracking(pkg));
}));

// Actualizar estado (bodega / chofer / admin)
router.patch('/:id/status', auth, roles(['WAREHOUSE', 'ADMIN', 'DRIVER']), wrap(async (req, res) => {
  const { status, message, proofPhoto, signature, failedReason } = req.body || {};
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Estado inválido' });

  const pkg = await prisma.package.findUnique({
    where: { id: req.params.id },
    include: { route: { select: { driverId: true } } }
  });
  if (!pkg) return res.status(404).json({ error: 'Paquete no encontrado' });

  if (req.user.role === 'DRIVER' && (!pkg.route || pkg.route.driverId !== req.user.id)) {
    return res.status(403).json({ error: 'Este paquete no está en tu ruta' });
  }
  const check = canTransition(req.user.role, pkg.status, status);
  if (!check.ok) return res.status(check.status).json({ error: check.error });

  if (status === 'DELIVERED' && !signature && !proofPhoto) {
    return res.status(400).json({ error: 'La entrega requiere firma o foto de respaldo' });
  }
  if (status === 'FAILED' && !String(failedReason || '').trim()) {
    return res.status(400).json({ error: 'Indica el motivo de la entrega fallida' });
  }

  const lat = toCoord(req.body.lat, 90);
  const lng = toCoord(req.body.lng, 180);
  const update = { status };
  if (status === 'DELIVERED') {
    Object.assign(update, {
      deliveredAt: new Date(),
      proofPhoto: proofPhoto || null,
      signature: signature || null,
      deliveryLat: lat,
      deliveryLng: lng
    });
  }
  if (status === 'FAILED') {
    Object.assign(update, { failedReason: String(failedReason).trim().slice(0, 300), deliveryLat: lat, deliveryLng: lng });
  }

  const [updated] = await prisma.$transaction([
    prisma.package.update({ where: { id: pkg.id }, data: update }),
    prisma.packageEvent.create({
      data: {
        packageId: pkg.id,
        status,
        message: String(message || `Estado: ${status}`).slice(0, 300),
        lat,
        lng
      }
    })
  ]);

  const io = req.app.get('io');
  if (io) io.to(`package-${updated.trackingNumber}`).emit('status-update', { trackingNumber: updated.trackingNumber, status });

  res.json(serializePackage(updated, req.user.role));
}));

// Escanear QR (chofer): solo paquetes de SU ruta, con vista sin datos confidenciales
router.post('/scan', auth, roles(['DRIVER']), wrap(async (req, res) => {
  const { trackingNumber, action } = req.body || {};
  if (typeof trackingNumber !== 'string' || !trackingNumber) return res.status(400).json({ error: 'trackingNumber requerido' });
  const pkg = await prisma.package.findUnique({
    where: { trackingNumber },
    include: { route: { select: { driverId: true } } }
  });
  if (!pkg) return res.status(404).json({ error: 'Paquete no encontrado' });
  if (!pkg.route || pkg.route.driverId !== req.user.id) {
    return res.status(403).json({ error: 'Este paquete no está asignado a tu ruta' });
  }
  res.json({ package: serializePackage(pkg, 'DRIVER'), message: `Escaneado para ${action || 'scan'}` });
}));

module.exports = router;
