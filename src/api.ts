import type { Empleado, Infraestructura, PrestamoHerramienta } from './config';

export interface DashboardData {
  infraestructura: Infraestructura[];
  empleados: Empleado[];
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? `La API respondió con ${response.status}.`);
  }
  return response.json() as Promise<T>;
}

export async function getDashboardData(): Promise<DashboardData> {
  return request<DashboardData>('/api/dashboard');
}

export async function createInfraestructura(data: Omit<Infraestructura, 'id'>): Promise<Infraestructura> {
  return request<Infraestructura>('/api/infraestructura', { method: 'POST', body: JSON.stringify(data) });
}

export async function createEmpleado(data: Omit<Empleado, 'id' | 'creado_en'>): Promise<Empleado> {
  return request<Empleado>('/api/empleados', { method: 'POST', body: JSON.stringify(data) });
}

export async function getPrestamos(): Promise<PrestamoHerramienta[]> {
  return request<PrestamoHerramienta[]>('/api/prestamos');
}

export async function createPrestamo(data: Omit<PrestamoHerramienta, 'id' | 'nombre_empleado' | 'fecha_prestamo' | 'fecha_devolucion'>): Promise<PrestamoHerramienta> {
  return request<PrestamoHerramienta>('/api/prestamos', { method: 'POST', body: JSON.stringify(data) });
}

export async function devolverPrestamo(id: number): Promise<PrestamoHerramienta> {
  return request<PrestamoHerramienta>(`/api/prestamos/${id}/devolver`, { method: 'PATCH' });
}

export async function updateInfraestructura(id: number, data: Omit<Infraestructura, 'id'>): Promise<Infraestructura> {
  return request<Infraestructura>(`/api/infraestructura/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function updateEmpleado(id: number, data: Omit<Empleado, 'id' | 'creado_en'>): Promise<Empleado> {
  return request<Empleado>(`/api/empleados/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function updatePrestamo(id: number, data: Omit<PrestamoHerramienta, 'id' | 'nombre_empleado' | 'fecha_prestamo'>): Promise<PrestamoHerramienta> {
  return request<PrestamoHerramienta>(`/api/prestamos/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function deleteInfraestructura(id: number): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/api/infraestructura/${id}`, { method: 'DELETE' });
}

export async function deleteEmpleado(id: number): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/api/empleados/${id}`, { method: 'DELETE' });
}

export async function deletePrestamo(id: number): Promise<{ success: boolean }> {
  return request<{ success: boolean }>(`/api/prestamos/${id}`, { method: 'DELETE' });
}
