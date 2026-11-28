import { Component, computed, signal, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Plus, Edit2, Trash2, Map, ShieldCheck, FileText, ClipboardList } from 'lucide-angular';
import { finalize, forkJoin } from 'rxjs';
import { ModalDialog } from '../shared/modal-dialog';
import { CondominiosService, type SolicitudAsignacion } from '../services/condominios.service';
import { EspaciosService } from '../services/espacios.service';
import { GastosComunesService } from '../services/gastos-comunes.service';
import { Condominio } from '../models/condominio.model';

@Component({
  selector: 'app-condominios',
  imports: [LucideAngularModule, FormsModule, ModalDialog],
  templateUrl: './condominios.html',
})
export class Condominios implements OnInit {
  private condominiosService = inject(CondominiosService);
  private espaciosService = inject(EspaciosService);
  private gastosComunesService = inject(GastosComunesService);

  protected readonly isModalOpen = signal(false);
  protected readonly modoEdicion = signal(false);
  protected readonly condominioEditando = signal<Condominio | null>(null);
  protected readonly formData = signal({
    nombre: '', direccion: '', tipo: 'A', cantidad_sectores: 1, plan: 'basico',
    registro_minvu: '', seguro_incendio: false, plan_emergencia: false
  });

  protected readonly modalEliminarVisible = signal(false);
  protected readonly condominioAEliminar = signal<Condominio | null>(null);
  protected readonly cargandoConteoAsociados = signal(false);
  protected readonly conteoAsociados = signal<{ espacios: number; gastos: number } | null>(null);

  ngOnInit() {
    this.condominiosService.loadCondominios();
    this.cargarSolicitudes();
  }

  protected readonly solicitudes = signal<SolicitudAsignacion[]>([]);
  protected readonly errorSolicitudes = signal<string | null>(null);

  protected cargarSolicitudes(): void {
    this.condominiosService.listarSolicitudes().subscribe({
      next: (solicitudes) => this.solicitudes.set(solicitudes),
      error: () => this.errorSolicitudes.set('No se pudieron cargar las solicitudes.'),
    });
  }

  // Ids con la aprobación en curso: un segundo clic sobre la misma fila no emite otro POST.
  protected readonly aprobandoIds = signal<ReadonlySet<number>>(new Set());

  private marcarAprobando(id: number, enCurso: boolean): void {
    this.aprobandoIds.update((ids) => {
      const copia = new Set(ids);
      if (enCurso) copia.add(id);
      else copia.delete(id);
      return copia;
    });
  }

  protected aprobarSolicitud(id: number): void {
    if (this.aprobandoIds().has(id)) return;
    this.marcarAprobando(id, true);
    const quitarFila = () => this.solicitudes.update((lista) => lista.filter((solicitud) => solicitud.id !== id));
    this.condominiosService
      .aprobarSolicitud(id)
      .pipe(finalize(() => this.marcarAprobando(id, false)))
      .subscribe({
        next: quitarFila,
        error: (err: { status?: number; error?: { message?: unknown } }) => {
          // 409: ya procesada (p. ej. un envío anterior sí llegó); no es un error para el admin.
          if (err?.status === 409) return quitarFila();
          // Un 422 trae el motivo (p. ej. la unidad ya no existe); se muestra tal cual.
          this.errorSolicitudes.set(
            typeof err?.error?.message === 'string' ? err.error.message : 'No se pudo aprobar la solicitud.',
          );
        },
      });
  }

  /** El admin reconoce el condominio por su nombre, no por el id. */
  protected nombreCondominio(id: number): string {
    return this.condominiosService.condominios().find((c) => c.id === id)?.nombre ?? `Condominio #${id}`;
  }

  protected readonly listaCondominios = this.condominiosService.condominios;
  
  protected readonly info = computed(() => {
    const apiData = this.condominiosService.condominioActivo();
    if (apiData) {
      return {
        nombre: apiData.nombre,
        direccion: apiData.direccion,
        registro_minvu: apiData.registro_minvu,
        seguro_incendio: !!apiData.seguro_incendio,
        plan_emergencia: !!apiData.plan_emergencia,
        tipo: apiData.tipo
      };
    }
    return null; // Si no hay seleccionado, devuelve null
  });

  protected seleccionar(c: any) {
    this.condominiosService.seleccionar(c);
  }

  protected abrirModalCrear(): void {
    this.formData.set({
      nombre: '', direccion: '', tipo: 'A', cantidad_sectores: 1, plan: 'basico',
      registro_minvu: '', seguro_incendio: false, plan_emergencia: false
    });
    this.modoEdicion.set(false);
    this.condominioEditando.set(null);
    this.condominiosService.error.set(null);
    this.isModalOpen.set(true);
  }

  protected abrirModalEditar(c: Condominio): void {
    this.formData.set({
      nombre: c.nombre,
      direccion: c.direccion,
      tipo: c.tipo,
      cantidad_sectores: c.cantidad_sectores,
      plan: c.plan,
      registro_minvu: c.registro_minvu ?? '',
      seguro_incendio: !!c.seguro_incendio,
      plan_emergencia: !!c.plan_emergencia,
    });
    this.modoEdicion.set(true);
    this.condominioEditando.set(c);
    this.condominiosService.error.set(null);
    this.isModalOpen.set(true);
  }

  protected readonly errorGuardado = this.condominiosService.error;
  // Bloquea el doble clic: sin esto cada clic emite otro POST/PUT/DELETE.
  protected readonly guardando = signal(false);

  protected guardarNuevo() {
    if (this.guardando()) return;
    const peticion = this.modoEdicion()
      ? (() => {
          const actual = this.condominioEditando();
          return actual ? this.condominiosService.actualizarCondominio(actual.id, this.formData()) : null;
        })()
      : this.condominiosService.crearCondominio(this.formData());

    if (!peticion) return;

    this.guardando.set(true);
    peticion.subscribe((resultado) => {
      this.guardando.set(false);
      if (resultado) {
        this.isModalOpen.set(false);
        this.modoEdicion.set(false);
        this.condominioEditando.set(null);
      }
      // Si resultado es null, el error ya quedo en errorGuardado() y el modal sigue abierto.
    });
  }

  protected abrirModalEliminar(c: Condominio): void {
    this.condominioAEliminar.set(c);
    this.conteoAsociados.set(null);
    this.condominiosService.error.set(null);
    this.modalEliminarVisible.set(true);
    this.cargandoConteoAsociados.set(true);
    forkJoin({
      espacios: this.espaciosService.listar(c.id),
      gastos: this.gastosComunesService.listar(String(c.id)),
    }).subscribe({
      next: ({ espacios, gastos }) => {
        this.conteoAsociados.set({ espacios: espacios.length, gastos: gastos.content.length });
        this.cargandoConteoAsociados.set(false);
      },
      // Si no se puede consultar (microservicio caído, etc.), no bloquea el
      // borrado: solo se omite el conteo y queda la advertencia genérica.
      error: () => this.cargandoConteoAsociados.set(false),
    });
  }

  protected cerrarModalEliminar(): void {
    this.modalEliminarVisible.set(false);
    this.condominioAEliminar.set(null);
    this.conteoAsociados.set(null);
  }

  protected confirmarEliminar(): void {
    const c = this.condominioAEliminar();
    if (!c || this.guardando()) return;
    this.guardando.set(true);
    this.condominiosService.eliminarCondominio(c.id).subscribe((exito) => {
      this.guardando.set(false);
      if (exito) {
        this.cerrarModalEliminar();
      }
      // Si no, el error ya quedo en errorGuardado() y el modal sigue abierto.
    });
  }

  protected readonly icMap = Map;
  protected readonly icShieldCheck = ShieldCheck;
  protected readonly icFileText = FileText;
  protected readonly icClipboardList = ClipboardList;
  protected readonly icPlus = Plus;
  protected readonly icEdit = Edit2;
  protected readonly icTrash = Trash2;
}
