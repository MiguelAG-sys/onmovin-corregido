require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

for (const key of ['DATABASE_URL', 'JWT_SECRET']) {
  if (!process.env[key]) {
    console.error(`❌ Falta la variable de entorno ${key}. Copia backend/.env.example a backend/.env y complétala.`);
    process.exit(1);
  }
}
if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  console.error('❌ JWT_SECRET debe tener al menos 32 caracteres en producción.');
  process.exit(1);
}

const prisma = require('./lib/prisma');
const authRoutes = require('./routes/auth');
const packageRoutes = require('./routes/packages');
const routeRoutes = require('./routes/routes');
const userRoutes = require('./routes/users');
const dashboardRoutes = require('./routes/dashboard');

const app = express();
const server = http.createServer(app);

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((s) => s.trim())
  : true; // desarrollo: cualquier origen (el frontend usa proxy de Vite)

const io = new Server(server, { cors: { origin: allowedOrigins, methods: ['GET', 'POST'] } });
app.set('io', io);

// Detrás de Render / Codespaces / Nginx hay un proxy
app.set('trust proxy', 1);

app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '10mb' })); // firmas y fotos en base64
app.use(express.urlencoded({ extended: true }));

app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/packages', packageRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/users', userRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'OnMoving API' }));

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// Manejador global de errores
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.code === 'P2002') return res.status(409).json({ error: 'Registro duplicado' });
  if (err.code === 'P2025') return res.status(404).json({ error: 'Registro no encontrado' });
  if (err.code === 'P2003') return res.status(400).json({ error: 'Referencia inválida (id inexistente)' });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Archivo demasiado grande (máx. 5 MB)' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Solicitud demasiado grande' });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// Socket.io: el tracking es público, pero las salas de chofer exigen JWT
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (token) {
    try { socket.user = jwt.verify(token, process.env.JWT_SECRET); } catch (e) { /* conexión anónima */ }
  }
  next();
});

io.on('connection', (socket) => {
  socket.on('join-tracking', (trackingNumber) => {
    if (typeof trackingNumber === 'string' && trackingNumber.length <= 40) socket.join(`package-${trackingNumber}`);
  });

  socket.on('join-driver', (driverId) => {
    if (socket.user && (socket.user.role === 'ADMIN' || (socket.user.role === 'DRIVER' && socket.user.id === driverId))) {
      socket.join(`driver-${driverId}`);
    }
  });
});

const PORT = process.env.PORT || 3001;
if (require.main === module) {
  server.listen(PORT, () => console.log(`🚀 OnMoving Backend corriendo en puerto ${PORT}`));
  const shutdown = async () => { await prisma.$disconnect(); process.exit(0); };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { app, server };
