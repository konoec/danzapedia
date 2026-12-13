import { createDanzapediaPgDb } from "@/infrastructure/db/client";
import { seedAdminUser } from "./seed-admin";

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required.");
  }

  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME ?? "Administrador Danzapedia";

  if (!email || !password) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.",
    );
  }

  const handle = createDanzapediaPgDb(connectionString);
  try {
    const result = await seedAdminUser(handle.db, { email, password, name });
    console.log(
      `Admin user ${result.status}: ${result.email} (id: ${result.userId}).`,
    );
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
