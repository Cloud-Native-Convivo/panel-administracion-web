import { HttpHeaders } from '@angular/common/http';

/**
 * Cabecera `Idempotency-Key` para mutaciones asíncronas del BFF. Llamarla una
 * vez por acción del usuario, fuera del Observable: así un `retry` (que
 * re-suscribe) reenvía la misma clave y el BFF devuelve el mismo ticket.
 * Una acción nueva llama de nuevo y obtiene otra clave.
 */
export function cabeceraIdempotencia(): HttpHeaders {
  return new HttpHeaders({ 'Idempotency-Key': crypto.randomUUID() });
}
