import { handler, packDive } from "../../../../lib/server/api";

export const onRequestGet = handler((_req, _secret, params) => packDive(params.pack, params.dive));
