import { handler, packs } from "../../../lib/server/api";

export const onRequestGet = handler(() => packs());
