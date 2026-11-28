import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { MonoTypeOperatorFunction, retry, throwError, timer } from 'rxjs';

/**
 * Cabecera `Idempotency-Key` para mutaciones asíncronas del BFF. Llamarla una
 * vez por acción del usuario, fuera del Observable: así un `retry` (que
 * re-suscribe) reenvía la misma clave y el BFF devuelve el mismo ticket.
 * Una acción nueva llama de nuevo y obtiene otra clave.
 */
export function cabeceraIdempotencia(): HttpHeaders {
  return new HttpHeaders({ 'Idempotency-Key': crypto.randomUUID() });
}

// Pausa breve antes de reenviar: deja que una caída de red momentánea se recupere.
const ESPERA_REINTENTO_RED_MS = 500;

/**
 * Reintenta una sola vez, y solo ante un error de red (`status === 0`, sin
 * respuesta HTTP). Re-suscribe la misma petición: reenvía la misma
 * `Idempotency-Key`, así que el BFF no duplica el ticket. Cualquier respuesta
 * HTTP (4xx/5xx) se propaga sin reintento.
 */
export function reintentarSiErrorDeRed<T>(): MonoTypeOperatorFunction<T> {
  return retry({
    count: 1,
    delay: (err) =>
      err instanceof HttpErrorResponse && err.status === 0
        ? timer(ESPERA_REINTENTO_RED_MS)
        : throwError(() => err),
  });
}
