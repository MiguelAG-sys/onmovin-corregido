# OnMoving Logistics

Plataforma de logística de primera y última milla para la Región Metropolitana de Chile.
*En movimiento. Siempre contigo.*

- **Backend:** Node.js + Express + Prisma + PostgreSQL + Socket.io (`backend/`)
- **Frontend:** React + Vite + Tailwind CSS (`frontend/`)

## Estructura del repositorio

Este proyecto va **en la raíz del repo** (`backend/`, `frontend/`, `.devcontainer/`, `render.yaml`…).
Si tu repo tiene una carpeta intermedia `onmoving/`, mueve su contenido a la raíz.

## Correr en GitHub Codespaces (recomendado)

1. En GitHub: **Code → Codespaces → Create codespace on main**. El `.devcontainer/` instala Node 20, PostgreSQL, las dependencias y crea `backend/.env` con un `JWT_SECRET` aleatorio. Espera a que termine.
2. En una terminal, crea las tablas y los datos demo (una sola vez):
   ```bash
   cd backend
   npm run db:setup
   ```
   Esto crea la carpeta `backend/prisma/migrations/`: **haz commit de ella** (la necesita Render/Docker).
3. Levanta el backend (terminal 1) y el frontend (terminal 2):
   ```bash
   cd backend && npm run dev
   cd frontend && npm run dev
   ```
4. Abre el puerto **5173** en la pestaña *Ports* de Codespaces. El frontend reenvía `/api` y `/socket.io` al backend, así que no hay que abrir el puerto 3001.

### Usuarios demo (contraseña `demo123`)

| Rol | Email |
|---|---|
| Admin | admin@onmoving.cl |
| Bodega | bodega@onmoving.cl |
| Chofer | chofer@onmoving.cl |
| Cliente | cliente@onmoving.cl |

Paquetes demo: `OMDEMO0001` (pendiente, para probar Bodega) y `OMDEMO0002`/`OMDEMO0003` (en la ruta del chofer demo). Tracking público: `/track/OMDEMO0002`.

## Correr en tu PC (Visual Studio Code)

```bash
docker compose up -d                 # PostgreSQL en localhost:5432
cd backend && cp .env.example .env   # y cambia JWT_SECRET
npm install && npm run db:setup && npm run dev
cd ../frontend && npm install && npm run dev
```

## Pruebas

```bash
cd backend && npm test
```
Son pruebas de lógica con Prisma simulado (no necesitan base de datos): roles, confidencialidad, transiciones de estado, carga masiva y validación de RUT. No reemplazan probar contra PostgreSQL real.

## Reglas de seguridad implementadas

- El registro público **siempre** crea clientes; bodega, chofer y admin los crea un ADMIN (`POST /api/users`).
- El chofer nunca recibe descripción ni RUT, y solo opera paquetes de **su** ruta.
- El tracking público solo muestra nombre abreviado, estado e historial.
- Cambios de estado validados por rol y transición (pendiente → bodega → reparto → entregado/fallido). Entregar exige firma o foto.
- Carga masiva todo-o-nada, máx. 500 filas y 5 MB, solo `.xlsx/.xls/.csv`.
- RUT chileno validado con Módulo 11.

## Despliegue

- **Render:** `render.yaml` (Blueprint). Requiere `backend/prisma/migrations/` commiteada.
- **Docker:** `backend/Dockerfile`. Ejecuta `npx prisma migrate deploy` antes de iniciar.

## Pendiente / conocido

- Regla XL "varias cajas para un mismo destinatario" y umbral de volumen definitivo (`backend/src/lib/packages.js`).
- Pantallas de frontend para crear rutas y usuarios (los endpoints ya existen).
- `xlsx@0.18.5` tiene vulnerabilidades conocidas y SheetJS ya no publica en npm; mitigado con autenticación, límite de tamaño y de filas. Conviene migrar a la distribución oficial de SheetJS o a `exceljs`.
- Es una PWA parcial: tiene manifest e iconos, pero no service worker ni modo offline.
- Optimización de rutas, tarifas, guías de despacho SII y clasificación de comunas aún no están implementados.
