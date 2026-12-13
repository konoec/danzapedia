import { createDanzapediaPgDb } from "./client";
import { seedUbigeo } from "./seed-ubigeo";

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required.");
  }

  const handle = createDanzapediaPgDb(connectionString);
  try {
    const result = await seedUbigeo(handle.db);
    console.log(
      `UBIGEO INEI seed complete: ${result.departamentos} departamentos, ${result.provincias} provincias, ${result.distritos} distritos.`,
    );
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
