import 'dotenv/config';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import mysql, { type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';

const app = express();
const port = Number(process.env.API_PORT ?? 3001);

// --- Credenciales de MySQL: obligatorias, sin valores por defecto inseguros (root sin contraseña) ---
const dbUser = process.env.DB_USER?.trim();
const dbPassword = process.env.DB_PASSWORD;
if (!dbUser || !dbPassword) {
  console.error(
    'Error de configuración: DB_USER y DB_PASSWORD son obligatorios en el archivo .env.\n' +
      'Crea un usuario de MySQL con permisos solo sobre la base de la aplicación (no uses root sin contraseña).',
  );
  process.exit(1);
}

const dbName = process.env.DB_NAME ?? 'oil_industry_control';
const pool = mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: dbUser,
  password: dbPassword,
  database: dbName,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
});

// --- Protección contra DNS rebinding: solo se aceptan cabeceras Host conocidas ---
const allowedHosts = new Set(
  (process.env.ALLOWED_HOSTS ?? `localhost:${port},127.0.0.1:${port}`)
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean),
);

// --- Token de la API: se exige en /api mediante la cabecera X-API-Token ---
let apiToken = process.env.API_TOKEN?.trim() ?? '';
if (!apiToken) {
  apiToken = randomBytes(32).toString('base64url');
  console.warn(
    `API_TOKEN no está definido en .env; se generó uno aleatorio para esta ejecución:\n  ${apiToken}\n` +
      'Defínelo en .env (API_TOKEN=...) para que el proxy de Vite pueda enviarlo al backend.',
  );
}
const apiTokenBuffer = Buffer.from(apiToken);

function tokenIsValid(provided: string | undefined): boolean {
  if (!provided) return false;
  const providedBuffer = Buffer.from(provided);
  return providedBuffer.length === apiTokenBuffer.length && timingSafeEqual(providedBuffer, apiTokenBuffer);
}

app.disable('x-powered-by');
app.use(helmet());
app.use((request: Request, response: Response, next: NextFunction) => {
  const host = (request.headers.host ?? '').toLowerCase();
  if (!allowedHosts.has(host)) {
    response.status(421).json({ error: 'Host no permitido.' });
    return;
  }
  next();
});
app.use('/api', (request: Request, response: Response, next: NextFunction) => {
  if (!tokenIsValid(request.get('x-api-token'))) {
    response.status(401).json({ error: 'Token de API ausente o inválido.' });
    return;
  }
  next();
});
app.use(express.json({ limit: '20kb' }));

// --- Validación de entrada ---
const ESTADOS_OPERATIVOS = ['Activo', 'En Mantenimiento', 'Inactivo'] as const;
const NIVELES_ACCESO = ['Operador', 'Supervisor', 'Administrador'] as const;
const ESTADOS_PRESTAMO = ['Prestado', 'Devuelto', 'En Revisión'] as const;
const MAX_INT = 2_147_483_647;

const texto = (max: number) => z.string().trim().min(1, 'Campo obligatorio.').max(max, `Máximo ${max} caracteres.`);
const fechaOpcional = z
  .union([z.iso.date(), z.literal(''), z.null()])
  .optional()
  .transform((value) => value || null);
const fechaHoraOpcional = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/, 'Fecha inválida.'), z.literal(''), z.null()])
  .optional()
  .transform((value) => value || null);

const idParamSchema = z.object({ id: z.coerce.number().int().positive().max(MAX_INT) });

const infraestructuraSchema = z.object({
  codigo_activo: texto(50),
  nombre_activo: texto(150),
  ubicacion_campo: texto(150),
  estado_operativo: z.enum(ESTADOS_OPERATIVOS),
  ultima_inspeccion: fechaOpcional,
});

const empleadoSchema = z.object({
  nombre: texto(150),
  cargo: texto(100),
  departamento: texto(100),
  nivel_acceso: z.enum(NIVELES_ACCESO),
});

const prestamoCreateSchema = z.object({
  codigo_herramienta: texto(50),
  nombre_herramienta: texto(150),
  empleado_id: z.number().int().positive().max(MAX_INT),
  estado_prestamo: z.enum(ESTADOS_PRESTAMO).optional().default('Prestado'),
});

const prestamoUpdateSchema = prestamoCreateSchema.extend({
  estado_prestamo: z.enum(ESTADOS_PRESTAMO),
  fecha_devolucion: fechaHoraOpcional,
});

function parseOr400<T extends z.ZodType>(schema: T, data: unknown, response: Response): z.infer<T> | null {
  const result = schema.safeParse(data);
  if (!result.success) {
    response.status(400).json({
      error: 'Datos inválidos.',
      detalles: result.error.issues.map((issue) => ({ campo: issue.path.join('.'), mensaje: issue.message })),
    });
    return null;
  }
  return result.data;
}

function parseId(request: Request, response: Response): number | null {
  const parsed = parseOr400(idParamSchema, request.params, response);
  return parsed ? parsed.id : null;
}

function hasCode(error: unknown, code: string): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === code);
}

const PRESTAMO_SELECT = `SELECT ph.id, ph.codigo_herramienta, ph.nombre_herramienta, ph.empleado_id, e.nombre as nombre_empleado,
              ph.estado_prestamo, ph.fecha_prestamo, ph.fecha_devolucion
       FROM prestamos_herramientas ph
       LEFT JOIN empleados e ON ph.empleado_id = e.id`;

async function getPrestamo(id: number): Promise<RowDataPacket | undefined> {
  const [rows] = await pool.execute<RowDataPacket[]>(`${PRESTAMO_SELECT} WHERE ph.id = ?`, [id]);
  return rows[0];
}

// --- Rutas ---
app.get('/api/health', async (_request, response) => {
  try {
    await pool.execute('SELECT 1');
    response.json({ connected: true, database: dbName });
  } catch (error) {
    console.error('MySQL health check failed:', error);
    response.status(503).json({ connected: false, error: 'No fue posible conectar con MySQL.' });
  }
});

app.get('/api/dashboard', async (_request, response) => {
  try {
    const [infraestructura] = await pool.execute(
      'SELECT id, codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion FROM infraestructura ORDER BY id DESC',
    );
    const [empleados] = await pool.execute(
      'SELECT id, nombre, cargo, departamento, nivel_acceso, creado_en FROM empleados ORDER BY id DESC',
    );
    response.json({ infraestructura, empleados });
  } catch (error) {
    console.error('Dashboard query failed:', error);
    response.status(503).json({ error: 'No fue posible leer las tablas de MySQL. Verifica que el esquema de la base esté creado y revisa el archivo .env.' });
  }
});

app.get('/api/infraestructura', async (_request, response) => {
  try {
    const [rows] = await pool.execute('SELECT id, codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion FROM infraestructura ORDER BY id DESC');
    response.json(rows);
  } catch (error) {
    console.error(error);
    response.status(503).json({ error: 'No fue posible leer infraestructura.' });
  }
});

app.get('/api/empleados', async (_request, response) => {
  try {
    const [rows] = await pool.execute('SELECT id, nombre, cargo, departamento, nivel_acceso, creado_en FROM empleados ORDER BY id DESC');
    response.json(rows);
  } catch (error) {
    console.error(error);
    response.status(503).json({ error: 'No fue posible leer empleados.' });
  }
});

app.post('/api/infraestructura', async (request, response) => {
  const data = parseOr400(infraestructuraSchema, request.body, response);
  if (!data) return;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO infraestructura (codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion) VALUES (?, ?, ?, ?, ?)',
      [data.codigo_activo, data.nombre_activo, data.ubicacion_campo, data.estado_operativo, data.ultima_inspeccion],
    );
    response.status(201).json({ id: result.insertId, ...data });
  } catch (error) {
    console.error('Create infraestructura failed:', error);
    if (hasCode(error, 'ER_DUP_ENTRY')) {
      response.status(409).json({ error: 'El código de activo ya existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible crear el activo.' });
  }
});

app.post('/api/empleados', async (request, response) => {
  const data = parseOr400(empleadoSchema, request.body, response);
  if (!data) return;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO empleados (nombre, cargo, departamento, nivel_acceso) VALUES (?, ?, ?, ?)',
      [data.nombre, data.cargo, data.departamento, data.nivel_acceso],
    );
    response.status(201).json({ id: result.insertId, ...data, creado_en: new Date().toISOString() });
  } catch (error) {
    console.error('Create empleado failed:', error);
    response.status(500).json({ error: 'No fue posible crear el empleado.' });
  }
});

app.get('/api/prestamos', async (_request, response) => {
  try {
    const [rows] = await pool.execute(`${PRESTAMO_SELECT} ORDER BY ph.id DESC`);
    response.json(rows);
  } catch (error) {
    console.error('Get prestamos failed:', error);
    response.status(503).json({ error: 'No fue posible leer préstamos.' });
  }
});

app.post('/api/prestamos', async (request, response) => {
  const data = parseOr400(prestamoCreateSchema, request.body, response);
  if (!data) return;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO prestamos_herramientas (codigo_herramienta, nombre_herramienta, empleado_id, estado_prestamo) VALUES (?, ?, ?, ?)',
      [data.codigo_herramienta, data.nombre_herramienta, data.empleado_id, data.estado_prestamo],
    );
    response.status(201).json(await getPrestamo(result.insertId));
  } catch (error) {
    console.error('Create prestamo failed:', error);
    if (hasCode(error, 'ER_NO_REFERENCED_ROW_2')) {
      response.status(400).json({ error: 'El empleado seleccionado no existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible crear el préstamo.' });
  }
});

app.patch('/api/prestamos/:id/devolver', async (request, response) => {
  const id = parseId(request, response);
  if (id === null) return;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      "UPDATE prestamos_herramientas SET estado_prestamo = 'Devuelto', fecha_devolucion = NOW() WHERE id = ?",
      [id],
    );
    if (result.affectedRows === 0) {
      response.status(404).json({ error: 'Préstamo no encontrado.' });
      return;
    }
    response.json(await getPrestamo(id));
  } catch (error) {
    console.error('Devolver prestamo failed:', error);
    response.status(500).json({ error: 'No fue posible procesar la devolución.' });
  }
});

app.put('/api/infraestructura/:id', async (request, response) => {
  const id = parseId(request, response);
  if (id === null) return;
  const data = parseOr400(infraestructuraSchema, request.body, response);
  if (!data) return;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE infraestructura SET codigo_activo = ?, nombre_activo = ?, ubicacion_campo = ?, estado_operativo = ?, ultima_inspeccion = ? WHERE id = ?',
      [data.codigo_activo, data.nombre_activo, data.ubicacion_campo, data.estado_operativo, data.ultima_inspeccion, id],
    );
    if (result.affectedRows === 0) {
      response.status(404).json({ error: 'Activo no encontrado.' });
      return;
    }
    response.json({ id, ...data });
  } catch (error) {
    console.error('Update infraestructura failed:', error);
    if (hasCode(error, 'ER_DUP_ENTRY')) {
      response.status(409).json({ error: 'El código de activo ya existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible actualizar el activo.' });
  }
});

app.put('/api/empleados/:id', async (request, response) => {
  const id = parseId(request, response);
  if (id === null) return;
  const data = parseOr400(empleadoSchema, request.body, response);
  if (!data) return;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE empleados SET nombre = ?, cargo = ?, departamento = ?, nivel_acceso = ? WHERE id = ?',
      [data.nombre, data.cargo, data.departamento, data.nivel_acceso, id],
    );
    if (result.affectedRows === 0) {
      response.status(404).json({ error: 'Empleado no encontrado.' });
      return;
    }
    response.json({ id, ...data });
  } catch (error) {
    console.error('Update empleado failed:', error);
    response.status(500).json({ error: 'No fue posible actualizar el empleado.' });
  }
});

app.put('/api/prestamos/:id', async (request, response) => {
  const id = parseId(request, response);
  if (id === null) return;
  const data = parseOr400(prestamoUpdateSchema, request.body, response);
  if (!data) return;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE prestamos_herramientas SET codigo_herramienta = ?, nombre_herramienta = ?, empleado_id = ?, estado_prestamo = ?, fecha_devolucion = ? WHERE id = ?',
      [data.codigo_herramienta, data.nombre_herramienta, data.empleado_id, data.estado_prestamo, data.fecha_devolucion, id],
    );
    if (result.affectedRows === 0) {
      response.status(404).json({ error: 'Préstamo no encontrado.' });
      return;
    }
    response.json(await getPrestamo(id));
  } catch (error) {
    console.error('Update prestamo failed:', error);
    if (hasCode(error, 'ER_NO_REFERENCED_ROW_2')) {
      response.status(400).json({ error: 'El empleado seleccionado no existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible actualizar el préstamo.' });
  }
});

function deleteRoute(path: string, table: 'infraestructura' | 'empleados' | 'prestamos_herramientas', notFound: string, failure: string) {
  app.delete(path, async (request, response) => {
    const id = parseId(request, response);
    if (id === null) return;
    try {
      const [result] = await pool.execute<ResultSetHeader>(`DELETE FROM ${table} WHERE id = ?`, [id]);
      if (result.affectedRows === 0) {
        response.status(404).json({ error: notFound });
        return;
      }
      response.json({ success: true });
    } catch (error) {
      console.error(`Delete ${table} failed:`, error);
      response.status(500).json({ error: failure });
    }
  });
}

deleteRoute('/api/infraestructura/:id', 'infraestructura', 'Activo no encontrado.', 'No fue posible eliminar el activo.');
deleteRoute('/api/empleados/:id', 'empleados', 'Empleado no encontrado.', 'No fue posible eliminar el empleado.');
deleteRoute('/api/prestamos/:id', 'prestamos_herramientas', 'Préstamo no encontrado.', 'No fue posible eliminar el préstamo.');

// Errores no controlados (JSON mal formado, cuerpo demasiado grande...): respuesta JSON sin trazas
app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 500;
  if (status >= 500) console.error('Unhandled error:', error);
  response.status(status).json({ error: status === 413 ? 'Cuerpo demasiado grande.' : status < 500 ? 'Solicitud inválida.' : 'Error interno.' });
});

app.listen(port, '127.0.0.1', () => {
  console.log(`API local escuchando en http://127.0.0.1:${port}`);
  console.log(`Hosts permitidos: ${[...allowedHosts].join(', ')}`);
});
