import { Pool } from "pg";
import { loadConfig, startServer } from "./server";

/** Punto de entrada: `npm start` en backend/ (lee backend/.env). */
async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const pool = new Pool({ connectionString: config.databaseUrl });
  const app = await startServer({
    pool,
    tls: config.tls,
    host: config.host,
    port: config.port,
    logStream: process.stdout,
    ...(config.mail ? { mail: config.mail } : {}),
  });
  const close = () => void app.close().then(() => pool.end());
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}

main().catch((error: unknown) => {
  // Solo el mensaje de configuración: nunca la cadena de conexión ni el contenido de los ficheros.
  console.error(error instanceof Error ? error.message : "No se pudo arrancar el backend.");
  process.exitCode = 1;
});
