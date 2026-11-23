-- Plantillas de proceso por tribu.
--
-- El problema que cierra: crear un proyecto acá es abrir un contenedor vacío y
-- cargar fases y tareas a mano. Para la tribu Product eso no alcanza —su
-- proceso de introducción de producto son 47 etapas en 7 fases, con
-- responsable, duración, dependencias y criterio de avance— así que el proceso
-- se quedó afuera, en cuatro copias divergentes de Google Sheets.
--
-- La tribu gana un catálogo de plantillas. La plantilla elegida al crear un
-- proyecto es su tipo. Instanciar produce una copia propia del proyecto: se
-- edita sin tocar la definición, y editar la definición no mueve los proyectos
-- ya creados.
--
-- Todo lo que agrega es opcional: una tribu sin catálogo crea proyectos
-- exactamente como antes de esta migración, y ninguna fila existente cambia.

-- 1. Nivel del nodo dentro del árbol de la plantilla -------------------------

CREATE TYPE "ProcessTemplateNodeKind" AS ENUM ('PHASE', 'TASK', 'SUBTASK');

-- 2. La plantilla -------------------------------------------------------------

CREATE TABLE "ProcessTemplate" (
    "id" TEXT NOT NULL,
    "tribe" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "retiredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ProcessTemplate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProcessTemplate_tribe_idx" ON "ProcessTemplate"("tribe");

-- Único parcial sobre las vivas, en SQL a mano como el resto de las identidades
-- de este schema: una plantilla borrada lógicamente no reserva su nombre.
CREATE UNIQUE INDEX "ProcessTemplate_tribe_name_key"
  ON "ProcessTemplate"("tribe", "name") WHERE "deletedAt" IS NULL;

-- 3. La versión ---------------------------------------------------------------
--
-- Modificar una plantilla publica una versión nueva y deja la anterior intacta,
-- porque hay proyectos que la referencian.

CREATE TABLE "ProcessTemplateVersion" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedById" TEXT,

    CONSTRAINT "ProcessTemplateVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProcessTemplateVersion_templateId_version_key"
  ON "ProcessTemplateVersion"("templateId", "version");
CREATE INDEX "ProcessTemplateVersion_templateId_idx"
  ON "ProcessTemplateVersion"("templateId");

ALTER TABLE "ProcessTemplateVersion" ADD CONSTRAINT "ProcessTemplateVersion_templateId_fkey"
  FOREIGN KEY ("templateId") REFERENCES "ProcessTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProcessTemplateVersion" ADD CONSTRAINT "ProcessTemplateVersion_publishedById_fkey"
  FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. Los nodos: fase, tarea, subtarea -----------------------------------------

CREATE TABLE "ProcessTemplateNode" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "kind" "ProcessTemplateNodeKind" NOT NULL,
    "parentId" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "owner" TEXT,
    "durationDays" INTEGER,
    "acceptanceCriteria" TEXT,
    "perDestination" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ProcessTemplateNode_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProcessTemplateNode_versionId_idx" ON "ProcessTemplateNode"("versionId");
CREATE INDEX "ProcessTemplateNode_parentId_idx" ON "ProcessTemplateNode"("parentId");

ALTER TABLE "ProcessTemplateNode" ADD CONSTRAINT "ProcessTemplateNode_versionId_fkey"
  FOREIGN KEY ("versionId") REFERENCES "ProcessTemplateVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProcessTemplateNode" ADD CONSTRAINT "ProcessTemplateNode_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "ProcessTemplateNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Qué hace una etapa en cada destino ---------------------------------------
--
-- La razón de ser de esta tabla es `applies`: el ensayo CB aplica a Argentina y
-- no a México. Hoy esa diferencia se escribe a mano, celda por celda, como
-- `N / A`.

CREATE TABLE "ProcessTemplateNodeDestination" (
    "id" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "applies" BOOLEAN NOT NULL DEFAULT true,
    "durationDays" INTEGER,

    CONSTRAINT "ProcessTemplateNodeDestination_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProcessTemplateNodeDestination_nodeId_destination_key"
  ON "ProcessTemplateNodeDestination"("nodeId", "destination");
CREATE INDEX "ProcessTemplateNodeDestination_nodeId_idx"
  ON "ProcessTemplateNodeDestination"("nodeId");

ALTER TABLE "ProcessTemplateNodeDestination" ADD CONSTRAINT "ProcessTemplateNodeDestination_nodeId_fkey"
  FOREIGN KEY ("nodeId") REFERENCES "ProcessTemplateNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. Precedencia entre nodos --------------------------------------------------

CREATE TABLE "ProcessTemplateDependency" (
    "id" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "dependsOnId" TEXT NOT NULL,
    "type" "DependencyType" NOT NULL DEFAULT 'FINISH_TO_START',

    CONSTRAINT "ProcessTemplateDependency_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProcessTemplateDependency_nodeId_dependsOnId_key"
  ON "ProcessTemplateDependency"("nodeId", "dependsOnId");
CREATE INDEX "ProcessTemplateDependency_dependsOnId_idx"
  ON "ProcessTemplateDependency"("dependsOnId");

ALTER TABLE "ProcessTemplateDependency" ADD CONSTRAINT "ProcessTemplateDependency_nodeId_fkey"
  FOREIGN KEY ("nodeId") REFERENCES "ProcessTemplateNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProcessTemplateDependency" ADD CONSTRAINT "ProcessTemplateDependency_dependsOnId_fkey"
  FOREIGN KEY ("dependsOnId") REFERENCES "ProcessTemplateNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 7. El origen y los destinos del proyecto ------------------------------------
--
-- Los tres opcionales: los proyectos que ya existen quedan sin plantilla y sin
-- destinos, y un proyecto sin plantilla de origen es un caso válido, no un error.
--
-- `destinations` va como `TEXT[]` pelado, sin NOT NULL ni DEFAULT, que es lo que
-- Prisma deriva de un `String[]` y lo que ya hace `Squad.tribes`. Agregarle un
-- default sería más estricto que el schema y `migrate dev` lo leería como drift.

ALTER TABLE "Project" ADD COLUMN "templateId" TEXT;
ALTER TABLE "Project" ADD COLUMN "templateVersionId" TEXT;
ALTER TABLE "Project" ADD COLUMN "destinations" TEXT[];

CREATE INDEX "Project_templateId_idx" ON "Project"("templateId");
CREATE INDEX "Project_templateVersionId_idx" ON "Project"("templateVersionId");

-- El origen se conserva aunque la plantilla se retire: es la línea base del
-- proceso. Por eso SET NULL y no CASCADE —y de hecho retirar no borra—.
ALTER TABLE "Project" ADD CONSTRAINT "Project_templateId_fkey"
  FOREIGN KEY ("templateId") REFERENCES "ProcessTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Project" ADD CONSTRAINT "Project_templateVersionId_fkey"
  FOREIGN KEY ("templateVersionId") REFERENCES "ProcessTemplateVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 8. Row Level Security -------------------------------------------------------
--
-- `access-and-audit` exige que la misma migración que crea una tabla la
-- habilite.

ALTER TABLE "ProcessTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProcessTemplateVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProcessTemplateNode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProcessTemplateNodeDestination" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProcessTemplateDependency" ENABLE ROW LEVEL SECURITY;
