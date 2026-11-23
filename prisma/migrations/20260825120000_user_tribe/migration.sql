-- La tribu de una persona: qué trabajo ve.
--
-- Nulo significa ver todo, que es lo que pasa hoy con todas: el alcance nunca
-- se aplicó, ni en la web —donde el selector era una cookie que cada uno
-- elegía— ni en el MCP, donde salía de un campo que nada escribía.
--
-- Nadie queda con tribu al aplicar esto. Es deliberado: asignarla es decidir qué
-- va a ver cada persona, y esa decisión la toma alguien, no una migración.
ALTER TABLE "User" ADD COLUMN "tribe" TEXT;
CREATE INDEX "User_tribe_idx" ON "User" ("tribe");
