import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MsalService } from '@azure/msal-angular';
import { of, Subject, throwError, TimeoutError } from 'rxjs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GastosComunes, MENSAJE_JOB_GASTO_FALLIDO } from './gastos-comunes';
import { MENSAJE_SIN_CONFIRMAR } from '../shared/mensajes-solicitud';
import { GastosComunesService } from '../services/gastos-comunes.service';
import { CondominiosService } from '../services/condominios.service';
import { UnidadesService } from '../services/unidades.service';
import { describirUnidad, type Unidad } from '../models/unidad.model';
import { type GastoComun } from '../models/gasto-comun.model';

const unidad = (numero: string, torre = 'UNICA', piso = '0'): Unidad => ({
  id: Number(numero),
  condominio_id: 1,
  torre,
  piso,
  numero,
  activa: true,
});
const condominioMock = (tipo: string) => ({
  condominioActivo: signal({ id: 1, nombre: 'Test', tipo }),
});

describe('GastosComunes Screen UI Actions', () => {
  let component: GastosComunes;
  let mockService: {
    listar: ReturnType<typeof vi.fn>;
    obtener: ReturnType<typeof vi.fn>;
    crear: ReturnType<typeof vi.fn>;
    actualizar: ReturnType<typeof vi.fn>;
    eliminar: ReturnType<typeof vi.fn>;
    registrarPago: ReturnType<typeof vi.fn>;
    listarPagos: ReturnType<typeof vi.fn>;
  };
  let mockMsal: {
    instance: {
      getActiveAccount: ReturnType<typeof vi.fn>;
      getAllAccounts: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    mockService = {
      listar: vi.fn().mockReturnValue(of({ content: [], totalPages: 0, totalElements: 0 })),
      obtener: vi.fn(),
      crear: vi.fn(),
      actualizar: vi.fn(),
      eliminar: vi.fn().mockReturnValue(of(void 0)),
      registrarPago: vi.fn(),
      listarPagos: vi.fn().mockReturnValue(of({ content: [], totalPages: 0, totalElements: 0 })),
    };
    mockMsal = {
      instance: {
        getActiveAccount: vi.fn().mockReturnValue({ idTokenClaims: { roles: ['ADMIN'] } }),
        getAllAccounts: vi.fn().mockReturnValue([]),
      },
    };

    TestBed.configureTestingModule({
      providers: [
        GastosComunes,
        { provide: GastosComunesService, useValue: mockService },
        { provide: MsalService, useValue: mockMsal },
        { provide: CondominiosService, useValue: condominioMock('A') },
        { provide: UnidadesService, useValue: { listar: vi.fn().mockReturnValue(of([])) } },
      ],
    });

    component = TestBed.inject(GastosComunes);
  });

  it('abrirNuevoCobro inicializa campos y muestra modal de cobro en modo creación', () => {
    (component as unknown as { abrirNuevoCobro: () => void }).abrirNuevoCobro();

    const state = component as unknown as {
      mostrarModalCobro: () => boolean;
      modoEdicionCobro: () => boolean;
      cobroUnidadId: () => string;
      cobroConcepto: () => string;
      cobroMonto: () => string;
    };
    expect(state.mostrarModalCobro()).toBe(true);
    expect(state.modoEdicionCobro()).toBe(false);
    expect(state.cobroUnidadId()).toBe('');
    expect(state.cobroConcepto()).toBe('');
    expect(state.cobroMonto()).toBe('');
  });

  it('abrirEditarCobro carga datos del gasto seleccionado y abre modal en modo edición', () => {
    const gastoMock: GastoComun = {
      id: 101,
      condominioId: '1',
      unidadId: 'DEP-402',
      concepto: 'Gasto común Mayo',
      monto: 85000,
      saldoPendiente: 85000,
      estado: 'PENDIENTE',
      origen: 'MANUAL',
      referenciaExterna: null,
      fechaCreacion: '2026-05-01T10:00:00Z',
      fechaVencimiento: '2026-05-15',
    };

    const state = component as unknown as {
      seleccionado: { set: (v: GastoComun | null) => void };
      abrirEditarCobro: () => void;
      mostrarModalCobro: () => boolean;
      modoEdicionCobro: () => boolean;
      cobroUnidadId: () => string;
      cobroConcepto: () => string;
      cobroMonto: () => string;
    };

    state.seleccionado.set(gastoMock);
    state.abrirEditarCobro();

    expect(state.mostrarModalCobro()).toBe(true);
    expect(state.modoEdicionCobro()).toBe(true);
    expect(state.cobroUnidadId()).toBe('DEP-402');
    expect(state.cobroConcepto()).toBe('Gasto común Mayo');
    expect(state.cobroMonto()).toBe('85000');
  });

  it('abrirRegistrarPago activa modal de pago con valores por defecto', () => {
    const state = component as unknown as {
      abrirRegistrarPago: () => void;
      mostrarRegistrarPago: () => boolean;
      pagoMetodo: () => string;
    };

    state.abrirRegistrarPago();

    expect(state.mostrarRegistrarPago()).toBe(true);
    expect(state.pagoMetodo()).toBe('TRANSFERENCIA');
  });

  it('abrirEliminarCobro y cerrarEliminarCobro manipulan visibilidad de confirmación', () => {
    const state = component as unknown as {
      abrirEliminarCobro: () => void;
      cerrarEliminarCobro: () => void;
      mostrarEliminarCobro: () => boolean;
    };

    state.abrirEliminarCobro();
    expect(state.mostrarEliminarCobro()).toBe(true);

    state.cerrarEliminarCobro();
    expect(state.mostrarEliminarCobro()).toBe(false);
  });

  it('renderiza la cabecera Monto con alineación a la derecha y skeleton loaders cuando está cargando', () => {
    mockService.listar = vi.fn().mockReturnValue(new Subject());
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [GastosComunes],
      providers: [
        { provide: GastosComunesService, useValue: mockService },
        { provide: MsalService, useValue: mockMsal },
        { provide: CondominiosService, useValue: { condominioActivo: signal({ id: 1, nombre: 'Test' }) } },
      ],
    });
    const fixture = TestBed.createComponent(GastosComunes);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.animate-pulse')).toBeTruthy();
    const ths = Array.from(compiled.querySelectorAll('th'));
    const thMonto = ths.find((th) => th.textContent?.trim() === 'Monto');
    expect(thMonto?.className).toContain('text-right');
  });
});

describe('GastosComunes: mutaciones esperan el job del 202', () => {
  type Estado = Record<string, unknown> & {
    seleccionado: { set: (v: GastoComun | null) => void };
  };
  type Signal = () => unknown;

  const gasto: GastoComun = {
    id: 7,
    condominioId: '1',
    unidadId: 'A-101',
    concepto: 'Cuota',
    monto: 1000,
    saldoPendiente: 1000,
    estado: 'PENDIENTE',
    origen: 'MANUAL',
    referenciaExterna: null,
    fechaCreacion: '2026-11-01T10:00:00Z',
    fechaVencimiento: null,
  };
  const aceptada = { ticket_id: 't1', estado: 'EN_COLA', status_url: '/x', creado_en: '' };

  // Cada operación: cómo abrir su modal, cómo confirmarla y qué signals mira.
  const operaciones = [
    {
      nombre: 'crear cobro',
      metodo: 'crear',
      abrir: (s: Estado) => {
        (s['abrirNuevoCobro'] as () => void)();
        (s['cobroUnidadId'] as { set: (v: string) => void }).set('Casa 101');
        (s['cobroConcepto'] as { set: (v: string) => void }).set('Cuota');
        (s['cobroMonto'] as { set: (v: string) => void }).set('1000');
      },
      confirmar: 'guardarCobro',
      modal: 'mostrarModalCobro',
      error: 'errorCobro',
    },
    {
      nombre: 'editar cobro',
      metodo: 'actualizar',
      abrir: (s: Estado) => (s['abrirEditarCobro'] as () => void)(),
      confirmar: 'guardarCobro',
      modal: 'mostrarModalCobro',
      error: 'errorCobro',
    },
    {
      nombre: 'eliminar cobro',
      metodo: 'eliminar',
      abrir: (s: Estado) => (s['abrirEliminarCobro'] as () => void)(),
      confirmar: 'confirmarEliminarCobro',
      modal: 'mostrarEliminarCobro',
      error: 'errorEliminar',
    },
    {
      nombre: 'registrar pago',
      metodo: 'registrarPago',
      abrir: (s: Estado) => {
        (s['abrirRegistrarPago'] as () => void)();
        (s['pagoMonto'] as { set: (v: string) => void }).set('500');
      },
      confirmar: 'guardarPago',
      modal: 'mostrarRegistrarPago',
      error: 'errorPago',
    },
  ];

  let job$: Subject<{ estado: string }>;
  let mockService: Record<string, ReturnType<typeof vi.fn>>;

  const preparar = (op: (typeof operaciones)[number]): Estado => {
    job$ = new Subject();
    mockService = {
      listar: vi.fn().mockReturnValue(of({ content: [gasto], totalPages: 1, totalElements: 1 })),
      obtener: vi.fn().mockReturnValue(of(gasto)),
      listarPagos: vi.fn().mockReturnValue(of({ content: [], totalPages: 0, totalElements: 0 })),
      crear: vi.fn(),
      actualizar: vi.fn(),
      eliminar: vi.fn(),
      registrarPago: vi.fn(),
      esperarJob: vi.fn().mockReturnValue(job$),
    };
    mockService[op.metodo].mockReturnValue(of(aceptada));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        GastosComunes,
        { provide: GastosComunesService, useValue: mockService },
        {
          provide: MsalService,
          useValue: {
            instance: {
              getActiveAccount: vi.fn().mockReturnValue({ idTokenClaims: { roles: ['ADMIN'] } }),
              getAllAccounts: vi.fn().mockReturnValue([]),
            },
          },
        },
        { provide: CondominiosService, useValue: condominioMock('B') },
        { provide: UnidadesService, useValue: { listar: vi.fn().mockReturnValue(of([unidad('101')])) } },
      ],
    });
    const s = TestBed.inject(GastosComunes) as unknown as Estado;
    s.seleccionado.set(gasto);
    op.abrir(s);
    (s[op.confirmar] as () => void)();
    return s;
  };

  it.each(operaciones)('$nombre: el modal sigue abierto hasta COMPLETADO y luego recarga la lista', (op) => {
    const s = preparar(op);

    expect(mockService['esperarJob']).toHaveBeenCalledWith('t1');
    expect((s[op.modal] as Signal)()).toBe(true);
    expect(mockService['listar']).not.toHaveBeenCalled();

    job$.next({ estado: 'COMPLETADO' });

    expect((s[op.modal] as Signal)()).toBe(false);
    expect(mockService['listar']).toHaveBeenCalled();
    expect((s[op.error] as Signal)()).toBeNull();
  });

  it.each(operaciones)('$nombre: job FALLIDO muestra error genérico y el modal sigue abierto', (op) => {
    const s = preparar(op);

    job$.next({ estado: 'FALLIDO' });

    expect((s[op.modal] as Signal)()).toBe(true);
    expect((s[op.error] as Signal)()).toBe(MENSAJE_JOB_GASTO_FALLIDO);
    expect(mockService['listar']).not.toHaveBeenCalled();
  });

  it.each(operaciones)('$nombre: si se agota la espera muestra error y el modal sigue abierto', (op) => {
    const s = preparar(op);

    job$.error(new TimeoutError());

    expect((s[op.modal] as Signal)()).toBe(true);
    expect((s[op.error] as Signal)()).toBe(MENSAJE_SIN_CONFIRMAR);
  });
});

describe('GastosComunes: la unidad del cobro se elige entre las del condominio', () => {
  const aceptada = { ticket_id: 't1', estado: 'EN_COLA', status_url: '/x', creado_en: '' };
  type Set = { set: (v: string) => void };

  const montar = (tipo: string, listar: ReturnType<typeof vi.fn>) => {
    // jsdom no implementa showModal(), que usa appModal al montar el <dialog>.
    HTMLDialogElement.prototype.showModal = vi.fn();
    const service = {
      listar: vi.fn().mockReturnValue(of({ content: [], totalPages: 0, totalElements: 0 })),
      crear: vi.fn().mockReturnValue(of(aceptada)),
      esperarJob: vi.fn().mockReturnValue(new Subject()),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [GastosComunes],
      providers: [
        { provide: GastosComunesService, useValue: service },
        {
          provide: MsalService,
          useValue: {
            instance: {
              getActiveAccount: vi.fn().mockReturnValue({ idTokenClaims: { roles: ['ADMIN'] } }),
              getAllAccounts: vi.fn().mockReturnValue([]),
            },
          },
        },
        { provide: CondominiosService, useValue: condominioMock(tipo) },
        { provide: UnidadesService, useValue: { listar } },
      ],
    });
    const fixture = TestBed.createComponent(GastosComunes);
    fixture.detectChanges();
    const c = fixture.componentInstance as unknown as Record<string, unknown>;
    (c['abrirNuevoCobro'] as () => void)();
    fixture.detectChanges();
    return { fixture, c, service };
  };
  const select = (f: { nativeElement: HTMLElement }) =>
    f.nativeElement.querySelector('select#cobro-unidad') as HTMLSelectElement;
  const rellenar = (c: Record<string, unknown>) => {
    (c['cobroConcepto'] as Set).set('Cuota');
    (c['cobroMonto'] as Set).set('1000');
  };

  it('lista las unidades con el texto de describirUnidad (tipo B)', () => {
    const lista = [unidad('13'), unidad('14')];
    const { fixture } = montar('B', vi.fn().mockReturnValue(of(lista)));

    const opciones = Array.from(select(fixture).options).map((o) => o.value);
    expect(opciones).toEqual(['', 'Casa 13', 'Casa 14']);
    expect(opciones.slice(1)).toEqual(lista.map((u) => describirUnidad('B', u)));
  });

  it('lista las unidades con el texto de describirUnidad (tipo A)', () => {
    const { fixture } = montar('A', vi.fn().mockReturnValue(of([unidad('504', 'B', '5')])));

    expect(Array.from(select(fixture).options).map((o) => o.value)).toContain(
      'Torre B · Piso 5 · Unidad 504',
    );
  });

  it('crear envía unidadId exactamente igual a describirUnidad', () => {
    const { fixture, c, service } = montar('B', vi.fn().mockReturnValue(of([unidad('13')])));
    rellenar(c);
    const sel = select(fixture);
    sel.value = 'Casa 13';
    sel.dispatchEvent(new Event('change'));

    (c['guardarCobro'] as () => void)();

    expect(service.crear.mock.calls[0][0].unidadId).toBe(describirUnidad('B', unidad('13')));
    expect(service.crear.mock.calls[0][0].unidadId).toBe('Casa 13');
  });

  it('sin unidad elegida o con texto fuera de la lista no se puede crear', () => {
    const { c } = montar('B', vi.fn().mockReturnValue(of([unidad('13')])));
    rellenar(c);
    expect(c['cobroValido']).toBe(false);

    (c['cobroUnidadId'] as Set).set('13');
    expect(c['cobroValido']).toBe(false);

    (c['cobroUnidadId'] as Set).set('Casa 13');
    expect(c['cobroValido']).toBe(true);
  });

  it('condominio sin unidades: mensaje, select deshabilitado y no se puede crear', () => {
    const { fixture, c } = montar('B', vi.fn().mockReturnValue(of([])));
    rellenar(c);

    expect(select(fixture).disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('sección Unidades');
    expect(c['cobroValido']).toBe(false);
  });

  it('cargando unidades: select deshabilitado', () => {
    const { fixture } = montar('B', vi.fn().mockReturnValue(new Subject()));

    expect(select(fixture).disabled).toBe(true);
    expect(select(fixture).options[0].textContent).toContain('Cargando');
  });

  it('error al cargar unidades: muestra mensaje y no se puede crear', () => {
    const { fixture, c } = montar('B', vi.fn().mockReturnValue(throwError(() => new Error('x'))));
    rellenar(c);
    (c['cobroUnidadId'] as Set).set('Casa 13');

    expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar las unidades');
    expect(c['cobroValido']).toBe(false);
  });

  it('modo edición: la unidad es solo lectura y no se piden unidades', () => {
    const listar = vi.fn().mockReturnValue(of([unidad('13')]));
    const { fixture, c } = montar('B', listar);
    listar.mockClear();
    (c['seleccionado'] as { set: (v: GastoComun) => void }).set({
      id: 1,
      condominioId: '1',
      unidadId: 'Casa 13',
      concepto: 'Cuota',
      monto: 1000,
      saldoPendiente: 1000,
      estado: 'PENDIENTE',
      origen: 'MANUAL',
      referenciaExterna: null,
      fechaCreacion: '2026-11-01T10:00:00Z',
      fechaVencimiento: null,
    });
    (c['abrirEditarCobro'] as () => void)();
    fixture.detectChanges();

    expect(select(fixture)).toBeNull();
    expect(listar).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Unidad Casa 13');
    expect(c['cobroValido']).toBe(true);
  });
});
