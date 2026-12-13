import { toNextJsHandler } from "better-auth/next-js";
import { getAppContainer } from "@/infrastructure/container";

export async function GET(request: Request): Promise<Response> {
  const { auth } = getAppContainer().getAuth();
  return toNextJsHandler(auth).GET(request);
}

export async function POST(request: Request): Promise<Response> {
  const { auth } = getAppContainer().getAuth();
  return toNextJsHandler(auth).POST(request);
}
