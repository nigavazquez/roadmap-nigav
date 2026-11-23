import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Identidad de quien opera, por llamada.
 *
 * El servidor se escribió para un operador único: la identidad se declaraba en
 * una variable de entorno y valía para todo el proceso. Al alcanzarlo por red eso
 * deja de servir — un proceso atiende a muchas personas a la vez, y la variable
 * no puede decir quién es cada una.
 *
 * Se usa almacenamiento asociado al contexto asíncrono y no un parámetro en cada
 * función porque hay trece lugares que preguntan quién opera. Pasarlo a mano por
 * los trece sería ruido en cada firma, y bastaría olvidarse de uno para que ese
 * camino siguiera leyendo la variable global — que es justo el error que este
 * cambio viene a eliminar.
 *
 * Cada petición tiene su propio contexto, así que dos personas operando al mismo
 * tiempo no se pisan.
 */
export interface McpIdentity {
  /** Correo de quien opera, ya verificado por quien abrió el contexto. */
  email: string;
  /** Squad al que se limitan las lecturas. `undefined` = el de la persona. */
  squad?: string;
  /** Si esta llamada puede mandar correos. Por omisión, no. */
  emails?: boolean;
}

const store = new AsyncLocalStorage<McpIdentity>();

/** Corre `fn` con la identidad dada. Todo lo que suceda adentro la ve. */
export function runWithIdentity<T>(identity: McpIdentity, fn: () => T): T {
  return store.run(identity, fn);
}

/**
 * Identidad de la llamada en curso, o `undefined` si no se abrió ningún
 * contexto — que es el caso del modo local, donde manda la configuración.
 */
export function currentIdentity(): McpIdentity | undefined {
  return store.getStore();
}
