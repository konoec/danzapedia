import { getAppContainer } from "@/infrastructure/container";
import { handlePresignUploadPost } from "@/infrastructure/http/media-upload-handler";

export async function POST(request: Request): Promise<Response> {
  const container = getAppContainer();
  return handlePresignUploadPost(request, container, container.mediaStorage);
}
