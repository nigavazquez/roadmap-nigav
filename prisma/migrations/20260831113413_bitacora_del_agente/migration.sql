-- La bitácora del agente vive en la misma tabla que los comentarios.
--
-- `kind` separa la conversación entre personas del rastro que deja un
-- asistente. Comparten forma —autor, fecha, contenido— y con ella las
-- menciones, el borrado lógico, los adjuntos y el renderizado; lo que cambia
-- son las reglas, y ésas van en el servicio, no en el esquema.
--
-- El default `HUMAN` deja bien a las filas que ya existen: todo lo comentado
-- hasta hoy lo escribió una persona.

CREATE TYPE "CommentKind" AS ENUM ('HUMAN', 'AGENT');

ALTER TABLE "Comment"
  ADD COLUMN "kind" "CommentKind" NOT NULL DEFAULT 'HUMAN';

-- El listado de la solapa es por tarea y en orden cronológico.
CREATE INDEX "Comment_taskId_createdAt_idx" ON "Comment"("taskId", "createdAt");
DROP INDEX IF EXISTS "Comment_taskId_idx";
