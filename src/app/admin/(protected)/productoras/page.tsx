import { ProductorasManager } from "@/components/admin/productoras-manager";
import { requireAdminPageSession } from "@/infrastructure/auth/page-session";
import { getAppContainer } from "@/infrastructure/container";

export const dynamic = "force-dynamic";

export default async function AdminProductorasPage() {
  await requireAdminPageSession();
  const container = getAppContainer();
  const productoras = await container.adminProductoraService.listAll();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Productoras</h1>
        <p className="text-sm text-muted-foreground">
          Administra el catálogo reutilizable de productoras audiovisuales.
        </p>
      </div>

      <ProductorasManager
        productoras={productoras}
        r2UploadEnabled={container.mediaStorage.isConfigured()}
      />
    </div>
  );
}
