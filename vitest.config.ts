import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    include: ["tests/**/*.{test,spec}.{ts,tsx}"],
    // Los tests de integración golpean una base real (varias idas y vueltas).
    testTimeout: 30000,
    hookTimeout: 30000,
    /**
     * Sin paralelismo entre archivos: los de integración comparten una sola
     * base, y un archivo que crea y borra proyectos hacía fallar al del export,
     * que lee todas las tareas. La suite entera corre en unos segundos, así que
     * el paralelismo no compraba nada y costaba fallos intermitentes.
     */
    fileParallelism: false,
    // El login no tiene dominio por defecto; los tests usan cuentas @example.com.
    env: { ALLOWED_EMAIL_DOMAIN: "example.com" },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@mcp": fileURLToPath(new URL("./mcp", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.js", import.meta.url)
      ),
    },
  },
});
