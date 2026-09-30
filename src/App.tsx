import { useEffect, useState } from 'react';
import type { ReactNode, FormEvent, ChangeEvent } from 'react';
import {
  Activity, AlertTriangle, CheckCircle2, Database, PlusCircle,
  ShieldAlert, Users, Wrench, X, Loader2, Package, RotateCcw, Edit, Trash2,
} from 'lucide-react';
import type { Empleado, Infraestructura, PrestamoHerramienta } from './config';
import { APP_CONFIG } from './config';
import { getDashboardData, createInfraestructura, createEmpleado, getPrestamos, createPrestamo, devolverPrestamo, updateInfraestructura, updateEmpleado, updatePrestamo, deleteInfraestructura, deleteEmpleado, deletePrestamo } from './api';
import './App.css';

type Tab = 'infraestructura' | 'empleados' | 'prestamos';
type ModalType = null | 'infraestructura' | 'empleados' | 'prestamos';

interface InfraFormData {
  codigo_activo: string;
  nombre_activo: string;
  ubicacion_campo: string;
  estado_operativo: Infraestructura['estado_operativo'];
  ultima_inspeccion: string;
}

interface EmpleadoFormData {
  nombre: string;
  cargo: string;
  departamento: string;
  nivel_acceso: Empleado['nivel_acceso'];
}

interface PrestamoFormData {
  codigo_herramienta: string;
  nombre_herramienta: string;
  empleado_id: string;
  estado_prestamo: PrestamoHerramienta['estado_prestamo'];
}

const ESTADOS_OPERATIVOS: Infraestructura['estado_operativo'][] = ['Activo', 'En Mantenimiento', 'Inactivo'];
const NIVELES_ACCESO: Empleado['nivel_acceso'][] = ['Operador', 'Supervisor', 'Administrador'];
const ESTADOS_PRESTAMO: PrestamoHerramienta['estado_prestamo'][] = ['Prestado', 'Devuelto', 'En Revisión'];

const INITIAL_INFRA_FORM: InfraFormData = {
  codigo_activo: '',
  nombre_activo: '',
  ubicacion_campo: '',
  estado_operativo: 'Activo',
  ultima_inspeccion: '',
};

const INITIAL_EMPLEADO_FORM: EmpleadoFormData = {
  nombre: '',
  cargo: '',
  departamento: '',
  nivel_acceso: 'Operador',
};

const INITIAL_PRESTAMO_FORM: PrestamoFormData = {
  codigo_herramienta: '',
  nombre_herramienta: '',
  empleado_id: '',
  estado_prestamo: 'Prestado',
};

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('infraestructura');
  const [infraestructuraList, setInfraestructuraList] = useState<Infraestructura[]>([]);
  const [empleadosList, setEmpleadosList] = useState<Empleado[]>([]);
  const [prestamosList, setPrestamosList] = useState<PrestamoHerramienta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalType, setModalType] = useState<ModalType>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [infraForm, setInfraForm] = useState<InfraFormData>(INITIAL_INFRA_FORM);
  const [empleadoForm, setEmpleadoForm] = useState<EmpleadoFormData>(INITIAL_EMPLEADO_FORM);
  const [prestamoForm, setPrestamoForm] = useState<PrestamoFormData>(INITIAL_PRESTAMO_FORM);

  const loadDashboard = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getDashboardData();
      setInfraestructuraList(data.infraestructura);
      setEmpleadosList(data.empleados);
      const prestamos = await getPrestamos();
      setPrestamosList(prestamos);
      setIsConnected(true);
    } catch (requestError) {
      setIsConnected(false);
      setError(requestError instanceof Error ? requestError.message : 'No fue posible conectar con la API local.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { void loadDashboard(); }, []);

  const openModal = (type: ModalType, editItem?: Infraestructura | Empleado | PrestamoHerramienta) => {
    setModalType(type);
    setSubmitError(null);
    setEditId(editItem?.id ?? null);
    if (type === 'infraestructura') {
      if (editItem) {
        const item = editItem as Infraestructura;
        setInfraForm({
          codigo_activo: item.codigo_activo,
          nombre_activo: item.nombre_activo,
          ubicacion_campo: item.ubicacion_campo,
          estado_operativo: item.estado_operativo,
          ultima_inspeccion: item.ultima_inspeccion ?? '',
        });
      } else {
        setInfraForm(INITIAL_INFRA_FORM);
      }
    }
    if (type === 'empleados') {
      if (editItem) {
        const item = editItem as Empleado;
        setEmpleadoForm({
          nombre: item.nombre,
          cargo: item.cargo,
          departamento: item.departamento,
          nivel_acceso: item.nivel_acceso,
        });
      } else {
        setEmpleadoForm(INITIAL_EMPLEADO_FORM);
      }
    }
    if (type === 'prestamos') {
      if (editItem) {
        const item = editItem as PrestamoHerramienta;
        setPrestamoForm({
          codigo_herramienta: item.codigo_herramienta,
          nombre_herramienta: item.nombre_herramienta,
          empleado_id: String(item.empleado_id),
          estado_prestamo: item.estado_prestamo,
        });
      } else {
        setPrestamoForm(INITIAL_PRESTAMO_FORM);
      }
    }
  };

  const closeModal = () => {
    setModalType(null);
    setEditId(null);
    setSubmitError(null);
  };

  const handleInfraChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setInfraForm(prev => ({ ...prev, [name]: value }));
  };

  const handleEmpleadoChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEmpleadoForm(prev => ({ ...prev, [name]: value }));
  };

  const handlePrestamoChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setPrestamoForm(prev => ({ ...prev, [name]: value }));
  };

  const handleInfraSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      if (editId) {
        const updated = await updateInfraestructura(editId, infraForm);
        setInfraestructuraList(prev => prev.map(item => item.id === editId ? updated : item));
      } else {
        const newItem = await createInfraestructura(infraForm);
        setInfraestructuraList(prev => [newItem, ...prev]);
      }
      closeModal();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : editId ? 'Error al actualizar el activo.' : 'Error al crear el activo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmpleadoSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      if (editId) {
        const updated = await updateEmpleado(editId, empleadoForm);
        setEmpleadosList(prev => prev.map(item => item.id === editId ? updated : item));
      } else {
        const newItem = await createEmpleado(empleadoForm);
        setEmpleadosList(prev => [newItem, ...prev]);
      }
      closeModal();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : editId ? 'Error al actualizar el empleado.' : 'Error al crear el empleado.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrestamoSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const payload = {
        codigo_herramienta: prestamoForm.codigo_herramienta,
        nombre_herramienta: prestamoForm.nombre_herramienta,
        empleado_id: Number(prestamoForm.empleado_id),
        estado_prestamo: prestamoForm.estado_prestamo,
      };
      if (editId) {
        const updated = await updatePrestamo(editId, payload);
        setPrestamosList(prev => prev.map(item => item.id === editId ? updated : item));
      } else {
        const newItem = await createPrestamo(payload);
        setPrestamosList(prev => [newItem, ...prev]);
      }
      closeModal();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : editId ? 'Error al actualizar el préstamo.' : 'Error al crear el préstamo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDevolverPrestamo = async (id: number) => {
    try {
      const updated = await devolverPrestamo(id);
      setPrestamosList(prev => prev.map(p => p.id === id ? updated : p));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Error al procesar la devolución.');
    }
  };

  const handleDeleteInfra = async (id: number) => {
    if (!window.confirm('¿Eliminar este activo?')) return;
    try {
      await deleteInfraestructura(id);
      setInfraestructuraList(prev => prev.filter(item => item.id !== id));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Error al eliminar el activo.');
    }
  };

  const handleDeleteEmpleado = async (id: number) => {
    if (!window.confirm('¿Eliminar este empleado?')) return;
    try {
      await deleteEmpleado(id);
      setEmpleadosList(prev => prev.filter(item => item.id !== id));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Error al eliminar el empleado.');
    }
  };

  const handleDeletePrestamo = async (id: number) => {
    if (!window.confirm('¿Eliminar este préstamo?')) return;
    try {
      await deletePrestamo(id);
      setPrestamosList(prev => prev.filter(item => item.id !== id));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Error al eliminar el préstamo.');
    }
  };

  const renderModal = () => {
    if (!modalType) return null;

    const isInfra = modalType === 'infraestructura';
    const isEmpleado = modalType === 'empleados';
    const isPrestamo = modalType === 'prestamos';
    const isEditing = editId !== null;
    const title = isInfra
      ? (isEditing ? 'Editar activo' : 'Registrar nuevo activo')
      : isEmpleado
      ? (isEditing ? 'Editar empleado' : 'Registrar nuevo empleado')
      : isEditing
      ? 'Editar préstamo'
      : 'Registrar nuevo préstamo';
    const onSubmit = isInfra ? handleInfraSubmit : isEmpleado ? handleEmpleadoSubmit : handlePrestamoSubmit;

    return (
      <div className="modal-overlay" onClick={closeModal} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal" onClick={e => e.stopPropagation()}>
          <header className="modal-header">
            <h3 id="modal-title">{title}</h3>
            <button className="modal-close" onClick={closeModal} aria-label="Cerrar"><X size={18} /></button>
          </header>
          <form onSubmit={onSubmit} className="modal-form">
            {submitError && <div className="modal-error"><AlertTriangle size={14} />{submitError}</div>}
            {isInfra && (
              <>
                <div className="form-row">
                  <label htmlFor="codigo_activo">Código de activo *</label>
                  <input id="codigo_activo" name="codigo_activo" type="text" value={infraForm.codigo_activo} onChange={handleInfraChange} required placeholder="Ej. POZ-001" />
                </div>
                <div className="form-row">
                  <label htmlFor="nombre_activo">Nombre del activo *</label>
                  <input id="nombre_activo" name="nombre_activo" type="text" value={infraForm.nombre_activo} onChange={handleInfraChange} required placeholder="Ej. Pozo Norte 1" />
                </div>
                <div className="form-row">
                  <label htmlFor="ubicacion_campo">Ubicación / Campo *</label>
                  <input id="ubicacion_campo" name="ubicacion_campo" type="text" value={infraForm.ubicacion_campo} onChange={handleInfraChange} required placeholder="Ej. Campo La Paz" />
                </div>
                <div className="form-row">
                  <label htmlFor="estado_operativo">Estado operativo *</label>
                  <select id="estado_operativo" name="estado_operativo" value={infraForm.estado_operativo} onChange={handleInfraChange} required>
                    {ESTADOS_OPERATIVOS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="form-row">
                  <label htmlFor="ultima_inspeccion">Última inspección</label>
                  <input id="ultima_inspeccion" name="ultima_inspeccion" type="date" value={infraForm.ultima_inspeccion} onChange={handleInfraChange} />
                </div>
              </>
            )}
            {isEmpleado && (
              <>
                <div className="form-row">
                  <label htmlFor="nombre">Nombre completo *</label>
                  <input id="nombre" name="nombre" type="text" value={empleadoForm.nombre} onChange={handleEmpleadoChange} required placeholder="Ej. Juan Pérez" />
                </div>
                <div className="form-row">
                  <label htmlFor="cargo">Cargo *</label>
                  <input id="cargo" name="cargo" type="text" value={empleadoForm.cargo} onChange={handleEmpleadoChange} required placeholder="Ej. Operador de perforación" />
                </div>
                <div className="form-row">
                  <label htmlFor="departamento">Departamento *</label>
                  <input id="departamento" name="departamento" type="text" value={empleadoForm.departamento} onChange={handleEmpleadoChange} required placeholder="Ej. Perforación" />
                </div>
                <div className="form-row">
                  <label htmlFor="nivel_acceso">Nivel de acceso *</label>
                  <select id="nivel_acceso" name="nivel_acceso" value={empleadoForm.nivel_acceso} onChange={handleEmpleadoChange} required>
                    {NIVELES_ACCESO.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </>
            )}
            {isPrestamo && (
              <>
                <div className="form-row">
                  <label htmlFor="codigo_herramienta">Código de herramienta *</label>
                  <input id="codigo_herramienta" name="codigo_herramienta" type="text" value={prestamoForm.codigo_herramienta} onChange={handlePrestamoChange} required placeholder="Ej. HERR-001" />
                </div>
                <div className="form-row">
                  <label htmlFor="nombre_herramienta">Nombre de la herramienta *</label>
                  <input id="nombre_herramienta" name="nombre_herramienta" type="text" value={prestamoForm.nombre_herramienta} onChange={handlePrestamoChange} required placeholder="Ej. Detector de gases" />
                </div>
                <div className="form-row">
                  <label htmlFor="empleado_id">Empleado responsable *</label>
                  <select id="empleado_id" name="empleado_id" value={prestamoForm.empleado_id} onChange={handlePrestamoChange} required>
                    <option value="">Seleccionar empleado</option>
                    {empleadosList.map(emp => <option key={emp.id} value={emp.id}>{emp.nombre} ({emp.cargo})</option>)}
                  </select>
                </div>
                <div className="form-row">
                  <label htmlFor="estado_prestamo">Estado del préstamo *</label>
                  <select id="estado_prestamo" name="estado_prestamo" value={prestamoForm.estado_prestamo} onChange={handlePrestamoChange} required>
                    {ESTADOS_PRESTAMO.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </>
            )}
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={closeModal} disabled={isSubmitting}>Cancelar</button>
              <button type="submit" className="btn-primary" disabled={isSubmitting}>
                {isSubmitting ? <> <Loader2 size={16} className="spin" /> Guardando… </> : <> <PlusCircle size={16} /> {editId ? 'Actualizar' : 'Guardar'} </>}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true"><Activity size={24} strokeWidth={2.2} /></div>
            <div>
              <p className="eyebrow">Industrial operations platform</p>
              <h1>{APP_CONFIG.appName}</h1>
              <p className="subtitle">Sistema de monitoreo y control industrial · Entorno local</p>
            </div>
          </div>
          <div className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`} role="status">
            <span className="status-dot" aria-hidden="true" />
            <span>{isConnected ? 'MySQL conectado' : 'MySQL desconectado'}</span>
          </div>
        </div>
      </header>

      <main className="dashboard-main">
        <section className="page-intro" aria-labelledby="dashboard-title">
          <div><p className="eyebrow">Centro de control / Resumen operativo</p><h2 id="dashboard-title">Panel de operaciones</h2></div>
          <span className="last-sync"><span className="sync-indicator" /> {isConnected ? 'Datos cargados desde MySQL local' : 'Esperando conexión con la API'}</span>
        </section>

        {error && <div className="error-banner" role="alert"><AlertTriangle size={18} /><div><strong>No hay conexión con la base de datos</strong><p>{error}</p></div><button type="button" onClick={() => void loadDashboard()}>Reintentar</button></div>}

        <section className="stats-grid" aria-label="Indicadores principales">
          <StatCard label="Activos de infraestructura" value={isLoading ? '—' : infraestructuraList.length} detail={isConnected ? 'Registros reales de MySQL' : 'Sin datos disponibles'} icon={<Database size={22} />} tone="blue" />
          <StatCard label="Personal autorizado" value={isLoading ? '—' : empleadosList.length} detail={isConnected ? 'Registros reales de MySQL' : 'Sin datos disponibles'} icon={<Users size={22} />} tone="emerald" />
          <article className="stat-card"><div><p className="stat-label">Estado del sistema</p><strong className={`status-value ${isConnected ? '' : 'offline'}`}>{isConnected ? <><CheckCircle2 size={20} /> Óptimo</> : <><AlertTriangle size={20} /> Sin conexión</>}</strong><span className="stat-detail">{isConnected ? 'API local y MySQL disponibles' : 'Inicia el servidor local'}</span></div><div className="stat-icon stat-icon-amber"><ShieldAlert size={22} /></div></article>
        </section>

        <nav className="tabs" aria-label="Módulos del sistema" role="tablist">
          <button className={activeTab === 'infraestructura' ? 'tab-button active' : 'tab-button'} onClick={() => setActiveTab('infraestructura')} aria-selected={activeTab === 'infraestructura'} role="tab"><Wrench size={17} /> Gestión de infraestructura y pozos</button>
          <button className={activeTab === 'empleados' ? 'tab-button active' : 'tab-button'} onClick={() => setActiveTab('empleados')} aria-selected={activeTab === 'empleados'} role="tab"><Users size={17} /> Control de personal y roles</button>
          <button className={activeTab === 'prestamos' ? 'tab-button active' : 'tab-button'} onClick={() => setActiveTab('prestamos')} aria-selected={activeTab === 'prestamos'} role="tab"><Package size={17} /> Control de Préstamos</button>
        </nav>

        <section className="data-panel">
          {activeTab === 'infraestructura' ? (
            <DataTableSection
              title="Inventario de infraestructura petrolera"
              description="Monitoreo del estado operativo y revisión de activos críticos."
              actionLabel="Registrar activo"
              onActionClick={() => openModal('infraestructura')}
              empty={!isLoading && infraestructuraList.length === 0}
            >
              {isLoading ? <LoadingRows /> : (
                <table>
                  <thead>
                    <tr><th>Código</th><th>Nombre del activo</th><th>Ubicación / campo</th><th>Estado operativo</th><th>Última inspección</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {infraestructuraList.map((item) => (
                      <tr key={item.id}>
                        <td className="code-cell">{item.codigo_activo}</td>
                        <td className="primary-cell">{item.nombre_activo}</td>
                        <td>{item.ubicacion_campo}</td>
                        <td><StatusBadge status={item.estado_operativo} /></td>
                        <td className="date-cell">{item.ultima_inspeccion ?? '—'}</td>
                        <td>
                          <button className="btn-action" onClick={() => openModal('infraestructura', item)} title="Editar activo"><Edit size={16} /></button>
                          <button className="btn-action btn-danger" onClick={() => handleDeleteInfra(item.id!)} title="Eliminar activo"><Trash2 size={16} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DataTableSection>
          ) : activeTab === 'empleados' ? (
            <DataTableSection
              title="Personal autorizado en planta"
              description="Gestión de roles, permisos y niveles de acceso al sistema de control."
              actionLabel="Registrar empleado"
              onActionClick={() => openModal('empleados')}
              empty={!isLoading && empleadosList.length === 0}
            >
              {isLoading ? <LoadingRows /> : (
                <table>
                  <thead>
                    <tr><th>Nombre completo</th><th>Cargo</th><th>Departamento</th><th>Nivel de acceso</th><th>Fecha de registro</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {empleadosList.map((employee) => (
                      <tr key={employee.id}>
                        <td className="primary-cell">{employee.nombre}</td>
                        <td>{employee.cargo}</td>
                        <td>{employee.departamento}</td>
                        <td><AccessBadge level={employee.nivel_acceso} /></td>
                        <td className="date-cell">{employee.creado_en ?? '—'}</td>
                        <td>
                          <button className="btn-action" onClick={() => openModal('empleados', employee)} title="Editar empleado"><Edit size={16} /></button>
                          <button className="btn-action btn-danger" onClick={() => handleDeleteEmpleado(employee.id!)} title="Eliminar empleado"><Trash2 size={16} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DataTableSection>
          ) : (
            <DataTableSection
              title="Control de préstamos y herramientas"
              description="Trazabilidad de equipos portátiles para evitar pérdidas en planta."
              actionLabel="Registrar préstamo"
              onActionClick={() => openModal('prestamos')}
              empty={!isLoading && prestamosList.length === 0}
            >
              {isLoading ? <LoadingRows /> : (
                <table>
                  <thead>
                    <tr><th>Código herramienta</th><th>Nombre del equipo</th><th>Operario responsable</th><th>Estado</th><th>Fecha préstamo</th><th>Fecha devolución</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {prestamosList.map((item) => (
                      <tr key={item.id}>
                        <td className="code-cell">{item.codigo_herramienta}</td>
                        <td className="primary-cell">{item.nombre_herramienta}</td>
                        <td>{item.nombre_empleado ?? `ID: ${item.empleado_id}`}</td>
                        <td><PrestamoBadge status={item.estado_prestamo} /></td>
                        <td className="date-cell">{item.fecha_prestamo ?? '—'}</td>
                        <td className="date-cell">{item.fecha_devolucion ?? '—'}</td>
                        <td>
                          {item.estado_prestamo === 'Prestado' && (
                            <button className="btn-action" onClick={() => handleDevolverPrestamo(item.id!)} title="Marcar como devuelto">
                              <RotateCcw size={16} />
                            </button>
                          )}
                          <button className="btn-action" onClick={() => openModal('prestamos', item)} title="Editar préstamo"><Edit size={16} /></button>
                          <button className="btn-action btn-danger" onClick={() => handleDeletePrestamo(item.id!)} title="Eliminar préstamo"><Trash2 size={16} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DataTableSection>
          )}
        </section>
      </main>
      <footer className="app-footer">{APP_CONFIG.appName} <span>·</span> Proyecto académico full-stack <span>·</span> v{APP_CONFIG.version}</footer>
      {renderModal()}
    </div>
  );
}

function StatCard({ label, value, detail, icon, tone }: { label: string; value: number | string; detail: string; icon: ReactNode; tone: 'blue' | 'emerald' }) {
  return (
    <article className="stat-card">
      <div>
        <p className="stat-label">{label}</p>
        <strong>{value}</strong>
        <span className="stat-detail">{detail}</span>
      </div>
      <div className={`stat-icon stat-icon-${tone}`}>{icon}</div>
    </article>
  );
}

function DataTableSection({
  title,
  description,
  actionLabel,
  onActionClick,
  empty,
  children,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onActionClick: () => void;
  empty: boolean;
  children: ReactNode;
}) {
  return (
    <div className="panel-content">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Registro maestro</p>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <button className="primary-action" type="button" onClick={onActionClick} disabled={empty}>
          <PlusCircle size={17} /> {actionLabel}
        </button>
      </div>
      {empty ? (
        <div className="empty-state">
          <Database size={26} />
          <strong>No hay registros en MySQL</strong>
          <p>Crea la base de datos y ejecuta el esquema SQL para comenzar.</p>
        </div>
      ) : (
        <div className="table-scroll"><div className="table-min-width">{children}</div></div>
      )}
    </div>
  );
}

function LoadingRows() {
  return <div className="loading-state"><span className="loading-spinner" /> Consultando registros en MySQL local…</div>;
}

function StatusBadge({ status }: { status: Infraestructura['estado_operativo'] }) {
  const isActive = status === 'Activo';
  return (
    <span className={`badge ${isActive ? 'badge-success' : status === 'En Mantenimiento' ? 'badge-warning' : 'badge-muted'}`}>
      {isActive ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}{status}
    </span>
  );
}

function AccessBadge({ level }: { level: Empleado['nivel_acceso'] }) {
  return (
    <span className={`badge ${level === 'Administrador' ? 'badge-purple' : level === 'Supervisor' ? 'badge-blue' : 'badge-muted'}`}>
      {level}
    </span>
  );
}

function PrestamoBadge({ status }: { status: PrestamoHerramienta['estado_prestamo'] }) {
  const isPrestado = status === 'Prestado';
  const isDevuelto = status === 'Devuelto';
  return (
    <span className={`badge ${isPrestado ? 'badge-warning' : isDevuelto ? 'badge-success' : 'badge-blue'}`}>
      {isPrestado ? <RotateCcw size={12} /> : isDevuelto ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}{status}
    </span>
  );
}

export default App;