import { logoRoutes } from "@/lib/logo/route";

// An auction's logo (lib/logo/logo.ts, lib/logo/route.ts says every answer):
//   GET ?v=N                    -> the picture at its current version
//   POST { secret, mime, data } -> the organiser sets it
//   DELETE { secret }           -> the organiser takes it off
const routes = logoRoutes("auction");
export const GET = routes.GET;
export const POST = routes.POST;
export const DELETE = routes.DELETE;
