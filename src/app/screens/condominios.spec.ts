import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject, of } from 'rxjs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Condominios } from './condominios';
import { CondominiosService } from '../services/condominios.service';
import { EspaciosService } from '../services/espacios.service';
import { GastosComunesService } from '../services/gastos-comunes.service';
import { Condominio } from '../models/condominio.model';

interface Pantalla {
  abrirModalCrear: () => void;
  abrirModalEliminar: (c: Condominio) => void;
  guardarNuevo: () => void;
  confirmarEliminar: () => void;
  guardando: () => boolean;
  isModalOpen: () => boolean;
  modalEliminarVisible: () => boolean;
}

describe('Condominios Screen: doble envio', () => {
  let mockService: {
    condominios: ReturnType<typeof signal<Condominio[]>>;
    condominioActivo: ReturnType<typeof signal<Condominio | null>>;
    error: ReturnType<typeof signal<string | null>>;
    loadCondominios: ReturnType<typeof vi.fn>;
    listarSolicitudes: ReturnType<typeof vi.fn>;
    crearCondominio: ReturnType<typeof vi.fn>;
    actualizarCondominio: ReturnType<typeof vi.fn>;
    eliminarCondominio: ReturnType<typeof vi.fn>;
  };
  const condominio = { id: 7, nombre: 'Los Aromos' } as Condominio;

  const crear = () => {
    const fixture = TestBed.createComponent(Condominios);
    fixture.detectChanges();
    return { fixture, pantalla: fixture.componentInstance as unknown as Pantalla, dom: fixture.nativeElement as HTMLElement };
  };

  const boton = (dom: HTMLElement, texto: string) =>
    Array.from(dom.querySelectorAll('button')).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;

  beforeEach(() => {
    // jsdom no implementa showModal(), que usa appModal al montar el <dialog>.
    HTMLDialogElement.prototype.showModal = vi.fn();
    mockService = {
      condominios: signal<Condominio[]>([]),
      condominioActivo: signal<Condominio | null>(null),
      error: signal<string | null>(null),
      loadCondominios: vi.fn(),
      listarSolicitudes: vi.fn().mockReturnValue(of([])),
      crearCondominio: vi.fn(),
      actualizarCondominio: vi.fn(),
      eliminarCondominio: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: CondominiosService, useValue: mockService },
        { provide: EspaciosService, useValue: { listar: vi.fn().mockReturnValue(of([])) } },
        { provide: GastosComunesService, useValue: { listar: vi.fn().mockReturnValue(of({ content: [] })) } },
      ],
    });
  });

  it('dos guardarNuevo seguidos emiten una sola peticion y el boton queda deshabilitado', () => {
    const enVuelo = new Subject<Condominio | null>();
    mockService.crearCondominio.mockReturnValue(enVuelo);
    const { fixture, pantalla, dom } = crear();
    pantalla.abrirModalCrear();
    fixture.detectChanges();

    pantalla.guardarNuevo();
    pantalla.guardarNuevo();
    fixture.detectChanges();

    expect(mockService.crearCondominio).toHaveBeenCalledTimes(1);
    expect(pantalla.guardando()).toBe(true);
    const guardar = boton(dom, 'Guardando');
    expect(guardar.disabled).toBe(true);

    enVuelo.next(condominio);
    fixture.detectChanges();

    expect(pantalla.guardando()).toBe(false);
    expect(pantalla.isModalOpen()).toBe(false);
  });

  it('si la peticion falla (resultado null) se rehabilita el boton y el modal sigue abierto', () => {
    const enVuelo = new Subject<Condominio | null>();
    mockService.crearCondominio.mockReturnValue(enVuelo);
    const { fixture, pantalla, dom } = crear();
    pantalla.abrirModalCrear();
    pantalla.guardarNuevo();

    enVuelo.next(null);
    fixture.detectChanges();

    expect(pantalla.guardando()).toBe(false);
    expect(pantalla.isModalOpen()).toBe(true);
    expect(boton(dom, 'Crear').disabled).toBe(false);
  });

  it('dos confirmarEliminar seguidos emiten un solo DELETE y el boton queda deshabilitado', () => {
    const enVuelo = new Subject<boolean>();
    mockService.eliminarCondominio.mockReturnValue(enVuelo);
    const { fixture, pantalla, dom } = crear();
    pantalla.abrirModalEliminar(condominio);
    fixture.detectChanges();

    pantalla.confirmarEliminar();
    pantalla.confirmarEliminar();
    fixture.detectChanges();

    expect(mockService.eliminarCondominio).toHaveBeenCalledTimes(1);
    expect(boton(dom, 'Eliminando').disabled).toBe(true);

    enVuelo.next(true);
    fixture.detectChanges();

    expect(pantalla.guardando()).toBe(false);
    expect(pantalla.modalEliminarVisible()).toBe(false);
  });
});
