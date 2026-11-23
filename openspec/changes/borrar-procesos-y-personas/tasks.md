## 1. Borrar una plantilla de proceso

- [x] 1.1 Agregar `deleteTemplate` a `src/modules/process-templates/service.ts`,
      que marca `deletedAt` y deja la entrada de auditoría con el actor
- [x] 1.2 Rechazar el borrado cuando exista al menos un proyecto nacido de esa
      plantilla, **contando también los borrados lógicamente**, con un error de
      dominio que diga que la salida es retirarla
- [x] 1.3 Exigir `template:manage`, que ya tiene el Technical Lead

## 2. Borrar a una persona del padrón

- [x] 2.1 Agregar el borrado a `src/modules/users/service.ts`, que marca
      `deletedAt` y audita
- [x] 2.2 Verificar que el correo sigue reservado: el único del esquema no es
      parcial en `User`, así que no hay nada que cambiar — confirmarlo con una
      prueba, no por lectura
- [x] 2.3 Confirmar que el historial y los comentarios de esa persona siguen
      resolviéndose a su nombre y no como «A process»

## 3. Las dos pantallas

- [x] 3.1 En procesos (`src/components/settings/process-templates.tsx`), sumar
      la acción de borrar junto a `Retire`, y **no ofrecerla** cuando la fila
      tiene proyectos
- [x] 3.2 En el padrón (`src/app/(app)/admin/users/`), sumar la acción de borrar
      junto a la baja, ofreciendo antes el recorrido de reasignación cuando la
      persona tiene trabajo asignado
- [x] 3.3 Confirmar que los listados no necesitan cambios: ya filtran por
      `deletedAt`

## 4. Pruebas

- [x] 4.1 Cubrir que una plantilla sin proyectos se borra, desaparece del
      catálogo y libera su nombre
- [x] 4.2 Cubrir que una plantilla con proyectos —incluido un proyecto borrado
      lógicamente— no se puede borrar
- [x] 4.3 Cubrir que una persona borrada sale del padrón y de los selectores
- [x] 4.4 Cubrir que su comentario y su entrada de auditoría siguen a su nombre
- [x] 4.5 Cubrir que su correo sigue sin poder reutilizarse para un alta nueva

## 5. Verificación sobre datos reales

- [x] 5.1 `openspec validate --specs --strict` en verde
- [x] 5.2 `npm run typecheck`, `npm run lint` y la suite en verde
- [ ] 5.3 Desplegar y borrar el proceso `test` de Platforms (0 proyectos),
      comprobando que el NPI queda intacto y que no ofrece borrar
- [ ] 5.4 Borrar a una persona inactiva sin trabajo asignado y comprobar que su
      historial sigue a su nombre
