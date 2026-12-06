import 'dotenv/config';
import express from 'express';
import mysql, { ResultSetHeader } from 'mysql2/promise';

const app = express();
const port = Number(process.env.API_PORT ?? 3001);

const pool = mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME ?? 'oil_industry_control',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
});

app.use(express.json());

app.get('/api/health', async (_request, response) => {
  try {
    await pool.query('SELECT 1');
    response.json({ connected: true, database: process.env.DB_NAME ?? 'oil_industry_control' });
  } catch (error) {
    console.error('MySQL health check failed:', error);
    response.status(503).json({ connected: false, error: 'No fue posible conectar con MySQL.' });
  }
});

app.get('/api/dashboard', async (_request, response) => {
  try {
    const [infraestructura] = await pool.query(
      'SELECT id, codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion FROM infraestructura ORDER BY id DESC',
    );
    const [empleados] = await pool.query(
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
    const [rows] = await pool.query('SELECT id, codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion FROM infraestructura ORDER BY id DESC');
    response.json(rows);
  } catch (error) {
    console.error(error);
    response.status(503).json({ error: 'No fue posible leer infraestructura.' });
  }
});

app.get('/api/empleados', async (_request, response) => {
  try {
    const [rows] = await pool.query('SELECT id, nombre, cargo, departamento, nivel_acceso, creado_en FROM empleados ORDER BY id DESC');
    response.json(rows);
  } catch (error) {
    console.error(error);
    response.status(503).json({ error: 'No fue posible leer empleados.' });
  }
});

app.post('/api/infraestructura', async (request, response) => {
  try {
    const { codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion } = request.body;
    if (!codigo_activo || !nombre_activo || !ubicacion_campo || !estado_operativo) {
      response.status(400).json({ error: 'Faltan campos obligatorios.' });
      return;
    }
    const [result] = await pool.query<ResultSetHeader[]>(
      'INSERT INTO infraestructura (codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion) VALUES (?, ?, ?, ?, ?)',
      [codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion || null]
    );
    response.status(201).json({ id: result[0].insertId, codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion });
  } catch (error) {
    console.error('Create infraestructura failed:', error);
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') {
      response.status(409).json({ error: 'El código de activo ya existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible crear el activo.' });
  }
});

app.post('/api/empleados', async (request, response) => {
  try {
    const { nombre, cargo, departamento, nivel_acceso } = request.body;
    if (!nombre || !cargo || !departamento || !nivel_acceso) {
      response.status(400).json({ error: 'Faltan campos obligatorios.' });
      return;
    }
    const [result] = await pool.query<ResultSetHeader[]>(
      'INSERT INTO empleados (nombre, cargo, departamento, nivel_acceso) VALUES (?, ?, ?, ?)',
      [nombre, cargo, departamento, nivel_acceso]
    );
    response.status(201).json({ id: result[0].insertId, nombre, cargo, departamento, nivel_acceso, creado_en: new Date().toISOString() });
  } catch (error) {
    console.error('Create empleado failed:', error);
    response.status(500).json({ error: 'No fue posible crear el empleado.' });
  }
});

app.get('/api/prestamos', async (_request, response) => {
  try {
    const [rows] = await pool.query(
      `SELECT ph.id, ph.codigo_herramienta, ph.nombre_herramienta, ph.empleado_id, e.nombre as nombre_empleado,
              ph.estado_prestamo, ph.fecha_prestamo, ph.fecha_devolucion
       FROM prestamos_herramientas ph
       LEFT JOIN empleados e ON ph.empleado_id = e.id
       ORDER BY ph.id DESC`
    );
    response.json(rows);
  } catch (error) {
    console.error('Get prestamos failed:', error);
    response.status(503).json({ error: 'No fue posible leer préstamos.' });
  }
});

app.post('/api/prestamos', async (request, response) => {
  try {
    const { codigo_herramienta, nombre_herramienta, empleado_id, estado_prestamo } = request.body;
    if (!codigo_herramienta || !nombre_herramienta || !empleado_id) {
      response.status(400).json({ error: 'Faltan campos obligatorios.' });
      return;
    }
    const [result] = await pool.query<ResultSetHeader[]>(
      'INSERT INTO prestamos_herramientas (codigo_herramienta, nombre_herramienta, empleado_id, estado_prestamo) VALUES (?, ?, ?, ?)',
      [codigo_herramienta, nombre_herramienta, empleado_id, estado_prestamo || 'Prestado']
    );
    const [newRow] = await pool.query<any[]>(
      `SELECT ph.id, ph.codigo_herramienta, ph.nombre_herramienta, ph.empleado_id, e.nombre as nombre_empleado,
              ph.estado_prestamo, ph.fecha_prestamo, ph.fecha_devolucion
       FROM prestamos_herramientas ph
       LEFT JOIN empleados e ON ph.empleado_id = e.id
       WHERE ph.id = ?`,
      [result[0].insertId]
    );
    response.status(201).json(newRow[0]);
  } catch (error) {
    console.error('Create prestamo failed:', error);
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_NO_REFERENCED_ROW_2') {
      response.status(400).json({ error: 'El empleado seleccionado no existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible crear el préstamo.' });
  }
});

app.patch('/api/prestamos/:id/devolver', async (request, response) => {
  try {
    const { id } = request.params;
    const [result] = await pool.query<ResultSetHeader[]>(
      'UPDATE prestamos_herramientas SET estado_prestamo = "Devuelto", fecha_devolucion = NOW() WHERE id = ?',
      [id]
    );
    if (result[0].affectedRows === 0) {
      response.status(404).json({ error: 'Préstamo no encontrado.' });
      return;
    }
    const [updatedRow] = await pool.query<any[]>(
      `SELECT ph.id, ph.codigo_herramienta, ph.nombre_herramienta, ph.empleado_id, e.nombre as nombre_empleado,
              ph.estado_prestamo, ph.fecha_prestamo, ph.fecha_devolucion
       FROM prestamos_herramientas ph
       LEFT JOIN empleados e ON ph.empleado_id = e.id
       WHERE ph.id = ?`,
      [id]
    );
    response.json(updatedRow[0]);
  } catch (error) {
    console.error('Devolver prestamo failed:', error);
    response.status(500).json({ error: 'No fue posible procesar la devolución.' });
  }
});

app.put('/api/infraestructura/:id', async (request, response) => {
  try {
    const { id } = request.params;
    const { codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion } = request.body;
    if (!codigo_activo || !nombre_activo || !ubicacion_campo || !estado_operativo) {
      response.status(400).json({ error: 'Faltan campos obligatorios.' });
      return;
    }
    const [result] = await pool.query<ResultSetHeader[]>(
      'UPDATE infraestructura SET codigo_activo = ?, nombre_activo = ?, ubicacion_campo = ?, estado_operativo = ?, ultima_inspeccion = ? WHERE id = ?',
      [codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion || null, id]
    );
    if (result[0].affectedRows === 0) {
      response.status(404).json({ error: 'Activo no encontrado.' });
      return;
    }
    response.json({ id: Number(id), codigo_activo, nombre_activo, ubicacion_campo, estado_operativo, ultima_inspeccion });
  } catch (error) {
    console.error('Update infraestructura failed:', error);
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') {
      response.status(409).json({ error: 'El código de activo ya existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible actualizar el activo.' });
  }
});

app.put('/api/empleados/:id', async (request, response) => {
  try {
    const { id } = request.params;
    const { nombre, cargo, departamento, nivel_acceso } = request.body;
    if (!nombre || !cargo || !departamento || !nivel_acceso) {
      response.status(400).json({ error: 'Faltan campos obligatorios.' });
      return;
    }
    const [result] = await pool.query<ResultSetHeader[]>(
      'UPDATE empleados SET nombre = ?, cargo = ?, departamento = ?, nivel_acceso = ? WHERE id = ?',
      [nombre, cargo, departamento, nivel_acceso, id]
    );
    if (result[0].affectedRows === 0) {
      response.status(404).json({ error: 'Empleado no encontrado.' });
      return;
    }
    response.json({ id: Number(id), nombre, cargo, departamento, nivel_acceso });
  } catch (error) {
    console.error('Update empleado failed:', error);
    response.status(500).json({ error: 'No fue posible actualizar el empleado.' });
  }
});

app.put('/api/prestamos/:id', async (request, response) => {
  try {
    const { id } = request.params;
    const { codigo_herramienta, nombre_herramienta, empleado_id, estado_prestamo, fecha_devolucion } = request.body;
    if (!codigo_herramienta || !nombre_herramienta || !empleado_id || !estado_prestamo) {
      response.status(400).json({ error: 'Faltan campos obligatorios.' });
      return;
    }
    const [result] = await pool.query<ResultSetHeader[]>(
      'UPDATE prestamos_herramientas SET codigo_herramienta = ?, nombre_herramienta = ?, empleado_id = ?, estado_prestamo = ?, fecha_devolucion = ? WHERE id = ?',
      [codigo_herramienta, nombre_herramienta, empleado_id, estado_prestamo, fecha_devolucion || null, id]
    );
    if (result[0].affectedRows === 0) {
      response.status(404).json({ error: 'Préstamo no encontrado.' });
      return;
    }
    const [updatedRow] = await pool.query<any[]>(
      `SELECT ph.id, ph.codigo_herramienta, ph.nombre_herramienta, ph.empleado_id, e.nombre as nombre_empleado,
              ph.estado_prestamo, ph.fecha_prestamo, ph.fecha_devolucion
       FROM prestamos_herramientas ph
       LEFT JOIN empleados e ON ph.empleado_id = e.id
       WHERE ph.id = ?`,
      [id]
    );
    response.json(updatedRow[0]);
  } catch (error) {
    console.error('Update prestamo failed:', error);
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_NO_REFERENCED_ROW_2') {
      response.status(400).json({ error: 'El empleado seleccionado no existe.' });
      return;
    }
    response.status(500).json({ error: 'No fue posible actualizar el préstamo.' });
  }
});

app.delete('/api/infraestructura/:id', async (request, response) => {
  try {
    const { id } = request.params;
    const [result] = await pool.query<ResultSetHeader[]>('DELETE FROM infraestructura WHERE id = ?', [id]);
    if (result[0].affectedRows === 0) {
      response.status(404).json({ error: 'Activo no encontrado.' });
      return;
    }
    response.json({ success: true });
  } catch (error) {
    console.error('Delete infraestructura failed:', error);
    response.status(500).json({ error: 'No fue posible eliminar el activo.' });
  }
});

app.delete('/api/empleados/:id', async (request, response) => {
  try {
    const { id } = request.params;
    const [result] = await pool.query<ResultSetHeader[]>('DELETE FROM empleados WHERE id = ?', [id]);
    if (result[0].affectedRows === 0) {
      response.status(404).json({ error: 'Empleado no encontrado.' });
      return;
    }
    response.json({ success: true });
  } catch (error) {
    console.error('Delete empleado failed:', error);
    response.status(500).json({ error: 'No fue posible eliminar el empleado.' });
  }
});

app.delete('/api/prestamos/:id', async (request, response) => {
  try {
    const { id } = request.params;
    const [result] = await pool.query<ResultSetHeader[]>('DELETE FROM prestamos_herramientas WHERE id = ?', [id]);
    if (result[0].affectedRows === 0) {
      response.status(404).json({ error: 'Préstamo no encontrado.' });
      return;
    }
    response.json({ success: true });
  } catch (error) {
    console.error('Delete prestamo failed:', error);
    response.status(500).json({ error: 'No fue posible eliminar el préstamo.' });
  }
});

app.listen(port, '127.0.0.1', () => {
  console.log(`API local escuchando en http://127.0.0.1:${port}`);
});
