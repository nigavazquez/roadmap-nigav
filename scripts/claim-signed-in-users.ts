/**
 * Audita la marca `User.isPlaceholder` contra la realidad, y corrige lo que se
 * puede corregir sin romper nada.
 *
 * La marca dice "esta persona todavía no inició sesión". La verdad de eso está
 * en otro lado: una fila en `Account`, que sólo existe si hubo un ingreso real
 * con Google. `listAllUsers` ya usaba ese criterio derivado para la pantalla de
 * administración (`accounts === 0`) mientras cuatro controles leían la marca
 * guardada, y las dos respuestas se habían separado en las dos direcciones:
 *
 *   · **Marcada pero con cuenta.** La prendía el importador de ADO y nadie la
 *     apagaba. La persona entraba con Google, trabajaba, y la app le seguía
 *     negando lo que depende de haber entrado: emitir una credencial MCP, usar
 *     una ya emitida, operar el servidor MCP y ser mencionada. Esto **se
 *     corrige acá**: apagar la marca sólo devuelve permisos a quien ya probó
 *     ser quien dice, y ninguna credencial vigente depende de que siga puesta.
 *
 *   · **Sin marca y sin cuenta.** El alta por invitación no la ponía, así que
 *     alguien pre-cargado a mano pasaba los cuatro controles sin haber entrado
 *     nunca. Ya está arreglado en el alta (`src/modules/users/service.ts`) para
 *     las nuevas, pero las filas viejas siguen así, y esto **no las toca**:
 *     prender la marca ahora dejaría de funcionar cualquier credencial MCP ya
 *     emitida a esas personas, en una app que no tiene ambiente de prueba. Se
 *     informan con su credencial vigente si la tienen, para decidir una por una.
 *
 * El arreglo de raíz del primer caso está en el evento `signIn`
 * (`src/lib/auth/claim-placeholder.ts`), pero corrige a cada uno en su próximo
 * ingreso. Este script no espera.
 *
 * Es re-ejecutable: lo que ya está bien no se vuelve a escribir. En una base
 * sana no reporta nada, así que sirve de control periódico.
 *
 * Uso:
 *   npx tsx scripts/claim-signed-in-users.ts           # ensayo: reporta, no escribe
 *   npx tsx scripts/claim-signed-in-users.ts --apply   # apaga las marcas del primer caso
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const APPLY = process.argv.slice(2).includes("--apply");

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Falta DATABASE_URL_UNPOOLED o DATABASE_URL.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const label = (u: { name: string | null; email: string }) =>
  `${(u.name ?? u.email).padEnd(28)} ${u.email}`;

async function main() {
  // Marcada pero con cuenta: entró de verdad y la app dice que no.
  const marcadaConCuenta = await prisma.user.findMany({
    where: { isPlaceholder: true, accounts: { some: {} } },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      accounts: { select: { provider: true } },
    },
  });

  // Sin marca y sin cuenta: nunca entró y la app la trata como si sí.
  const sinMarcaSinCuenta = await prisma.user.findMany({
    where: { isPlaceholder: false, accounts: { none: {} } },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      _count: { select: { mcpCredentials: true } },
    },
  });

  // El caso legítimo de la marca, para que los ceros de arriba no se lean como
  // "no hay placeholders".
  const coherentes = await prisma.user.count({
    where: { isPlaceholder: true, accounts: { none: {} } },
  });

  console.log("\n── Marcada como que no entró, pero tiene cuenta ─────────");
  if (marcadaConCuenta.length === 0) {
    console.log("  (ninguna)");
  }
  for (const u of marcadaConCuenta) {
    const providers = [...new Set(u.accounts.map((a) => a.provider))].join(", ");
    console.log(
      `  · ${label(u)}  [${providers}]${u.isActive ? "" : "  (inactiva)"}`
    );
  }

  if (APPLY && marcadaConCuenta.length > 0) {
    /*
      Por id y en un updateMany, no una por una: es el mismo cambio para todas,
      así que o quedan todas o no queda ninguna.
    */
    const { count } = await prisma.user.updateMany({
      where: { id: { in: marcadaConCuenta.map((u) => u.id) } },
      data: { isPlaceholder: false },
    });
    // La misma entrada que escribe el evento de ingreso, con el actor vacío:
    // esto no lo hizo una persona, lo corrigió el backfill.
    await prisma.activityLog.createMany({
      data: marcadaConCuenta.map((u) => ({
        actorId: null,
        action: "UPDATE" as const,
        entityType: "User",
        entityId: u.id,
        field: "isPlaceholder",
        oldValue: "true",
        newValue: "false",
      })),
    });
    console.log(`\n  → ${count} marca(s) apagada(s).`);
  }

  console.log("\n── Sin marca, pero nunca entró ─────────────────────────");
  console.log("   (no se escribe: ver el encabezado del script)");
  if (sinMarcaSinCuenta.length === 0) {
    console.log("  (ninguna)");
  }
  for (const u of sinMarcaSinCuenta) {
    const creds = u._count.mcpCredentials;
    const aviso = creds > 0 ? `  ⚠ ${creds} credencial(es) MCP vigente(s)` : "";
    console.log(`  · ${label(u)}${u.isActive ? "" : "  (inactiva)"}${aviso}`);
  }

  console.log(
    `\n${coherentes} placeholder(s) sin cuenta: no entraron nunca, la marca es correcta.`
  );

  if (!APPLY) {
    console.log("\nEnsayo: no se escribió nada. Volvé a correr con --apply.\n");
  } else {
    console.log("");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
