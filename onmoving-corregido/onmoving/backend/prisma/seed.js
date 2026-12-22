require('dotenv').config();
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const prisma = require('../src/lib/prisma');

async function main() {
  const hash = await bcrypt.hash('demo123', 10);
  const base = { password: hash };

  const admin = await prisma.user.upsert({ where: { email: 'admin@onmoving.cl' }, update: {}, create: { ...base, email: 'admin@onmoving.cl', name: 'Admin OnMoving', role: 'ADMIN' } });
  await prisma.user.upsert({ where: { email: 'bodega@onmoving.cl' }, update: {}, create: { ...base, email: 'bodega@onmoving.cl', name: 'Operador Bodega', role: 'WAREHOUSE' } });
  const driver = await prisma.user.upsert({ where: { email: 'chofer@onmoving.cl' }, update: {}, create: { ...base, email: 'chofer@onmoving.cl', name: 'Chofer Demo', role: 'DRIVER', phone: '+56912345678' } });
  const client = await prisma.user.upsert({ where: { email: 'cliente@onmoving.cl' }, update: {}, create: { ...base, email: 'cliente@onmoving.cl', name: 'Cliente Demo', role: 'CLIENT', company: 'Empresa Ejemplo' } });

  // Datos demo para probar bodega y app de chofer (idempotente)
  const trackingBase = process.env.TRACKING_BASE_URL || 'https://onmoving.cl/track';
  const route = await prisma.route.upsert({
    where: { id: 'demo-route-1' },
    update: {},
    create: { id: 'demo-route-1', name: 'Ruta demo Santiago Centro', date: new Date(), driverId: driver.id }
  });

  const demo = [
    { trackingNumber: 'OMDEMO0001', recipientName: 'María González Soto', recipientAddress: 'Av. Providencia 1234, Providencia', weight: 3.5, type: 'STANDARD', status: 'PENDING', routeId: null },
    { trackingNumber: 'OMDEMO0002', recipientName: 'Pedro Rojas Díaz', recipientAddress: 'Los Leones 456, Ñuñoa', weight: 8, type: 'STANDARD', status: 'OUT_FOR_DELIVERY', routeId: route.id },
    { trackingNumber: 'OMDEMO0003', recipientName: 'Camila Pérez Núñez', recipientAddress: 'Gran Avenida 7890, San Miguel', weight: 25, type: 'XL', status: 'OUT_FOR_DELIVERY', routeId: route.id }
  ];
  for (const d of demo) {
    const qrCode = await QRCode.toDataURL(`${trackingBase}/${d.trackingNumber}`);
    await prisma.package.upsert({
      where: { trackingNumber: d.trackingNumber },
      update: {},
      create: {
        ...d,
        senderId: client.id,
        recipientPhone: '+56911112222',
        description: 'Contenido confidencial de demostración',
        qrCode,
        events: { create: { status: d.status, message: 'Paquete demo' } }
      }
    });
  }
  console.log('Seed completado. Password para todos los usuarios: demo123');
  console.log('Paquetes demo: OMDEMO0001 (pendiente), OMDEMO0002 y OMDEMO0003 (en ruta del chofer demo)');
  return admin;
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
