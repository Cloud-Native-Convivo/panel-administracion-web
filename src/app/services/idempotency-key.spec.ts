import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable, retry } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  describe('reintento ante error de red', () => {
    const errorRed = { status: 0, statusText: 'Unknown Error' };
    const acciones: [string, () => Observable<unknown>, string][] = [
      [
        'espacios.crear',
        () => espacios.crear({ condominio_id: 1, nombre: 'Piscina', capacidad: 20 }),
        'POST',
      ],
      ['reservas.cancelar', () => reservas.cancelar(7), 'DELETE'],
      ['gastos.crear', () => gastos.crear(nuevoGasto), 'POST'],
    ];

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it.each(acciones)(
      '%s: error de red y luego éxito envía 2 peticiones con la misma clave',
      (_n, accion, metodo) => {
        let ok = false;
        accion().subscribe(() => (ok = true));

        const primero = http.expectOne((r) => r.method === metodo);
        const clave = primero.request.headers.get(CABECERA);
        primero.error(new ProgressEvent('error'), errorRed);

        vi.advanceTimersByTime(500);
        const segundo = http.expectOne((r) => r.method === metodo);
        expect(segundo.request.headers.get(CABECERA)).toBe(clave);
        segundo.flush({});
        expect(ok).toBe(true);
      },
    );

    it('dos errores de red seguidos fallan tras 2 peticiones', () => {
      let status: number | undefined;
      reservas.cancelar(7).subscribe({ error: (e) => (status = e.status) });

      http.expectOne((r) => r.method === 'DELETE').error(new ProgressEvent('error'), errorRed);
      vi.advanceTimersByTime(500);
      http.expectOne((r) => r.method === 'DELETE').error(new ProgressEvent('error'), errorRed);
      vi.advanceTimersByTime(500);

      expect(status).toBe(0);
      http.expectNone((r) => r.method === 'DELETE');
    });

    it('una respuesta HTTP (503) no se reintenta', () => {
      let status: number | undefined;
      espacios.eliminar(5, 1).subscribe({ error: (e) => (status = e.status) });

      http
        .expectOne((r) => r.method === 'DELETE')
        .flush(null, { status: 503, statusText: 'Service Unavailable' });
      vi.advanceTimersByTime(500);

      expect(status).toBe(503);
      http.expectNone((r) => r.method === 'DELETE');
    });
  });
});
