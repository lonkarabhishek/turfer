import { logoRoutes } from "@/lib/logo/route";

// A live tournament's logo (lib/logo/logo.ts, lib/logo/route.ts says every answer):
//   GET ?v=N                    -> the picture at its current version
//   POST { secret, mime, data } -> the organiser (or a manager) sets it
//   DELETE { secret }           -> the organiser (or a manager) takes it off
const routes = logoRoutes("tournament");
export const GET = routes.GET;
export const POST = routes.POST;
export const DELETE = routes.DELETE;
