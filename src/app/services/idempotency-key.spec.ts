import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { retry } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EspaciosService } from './espacios.service';
import { GastosComunesService } from './gastos-comunes.service';
import { ReservasService } from './reservas.service';

// Misma regex que valida el BFF (leerIdempotencyKey).
const REGEX_BFF = /^[A-Za-z0-9_\-.:]{1,128}$/;
const CABECERA = 'Idempotency-Key';

describe('Idempotency-Key en mutaciones asíncronas', () => {
  let espacios: EspaciosService;
  let reservas: ReservasService;
  let gastos: GastosComunesService;
  let http: HttpTestingController;

  const nuevoGasto = { condominioId: '1', unidadId: 'U1', concepto: 'Agua', monto: 1000, fechaVencimiento: null };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    espacios = TestBed.inject(EspaciosService);
    reservas = TestBed.inject(ReservasService);
    gastos = TestBed.inject(GastosComunesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('cada mutación envía una clave válida para el BFF', () => {
    espacios.crear({ condominio_id: 1, nombre: 'Piscina', capacidad: 20 }).subscribe();
    espacios.actualizar(5, 1, { nombre: 'Nuevo' }).subscribe();
    espacios.eliminar(5, 1).subscribe();
    reservas.cancelar(7).subscribe();
    gastos.crear(nuevoGasto).subscribe();
    gastos.actualizar(3, 'U1', '1', { concepto: 'Agua', monto: 1000, fechaVencimiento: null }).subscribe();
    gastos.eliminar(3, '1').subscribe();
    gastos.registrarPago(3, '1', { monto: 500, metodo: 'TRANSFERENCIA', comprobante: null }).subscribe();

    const reqs = http.match(() => true);
    expect(reqs).toHaveLength(8);
    for (const req of reqs) {
      expect(req.request.headers.get(CABECERA)).toMatch(REGEX_BFF);
      req.flush({});
    }
  });

  it('un reintento de la misma acción reenvía la misma clave', () => {
    espacios.crear({ condominio_id: 1, nombre: 'Piscina', capacidad: 20 }).pipe(retry(1)).subscribe();

    const primero = http.expectOne((r) => r.method === 'POST');
    const clave = primero.request.headers.get(CABECERA);
    primero.flush(null, { status: 503, statusText: 'Service Unavailable' });

    const segundo = http.expectOne((r) => r.method === 'POST');
    expect(segundo.request.headers.get(CABECERA)).toBe(clave);
    segundo.flush({});
  });

  it('dos acciones distintas usan claves distintas', () => {
    reservas.cancelar(7).subscribe();
    reservas.cancelar(7).subscribe();

    const [a, b] = http.match((r) => r.method === 'DELETE');
    expect(a.request.headers.get(CABECERA)).not.toBe(b.request.headers.get(CABECERA));
    a.flush({});
    b.flush({});
  });

  it('las lecturas (GET) no envían la cabecera', () => {
    espacios.listar(1).subscribe();
    reservas.listar().subscribe();
    gastos.listar('1').subscribe();
    espacios.consultarJob('t1').subscribe();

    const reqs = http.match(() => true);
    expect(reqs).toHaveLength(4);
    for (const req of reqs) {
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.has(CABECERA)).toBe(false);
      req.flush([]);
    }
  });
});
