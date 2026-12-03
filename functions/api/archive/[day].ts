import { archive, handler } from "../../../lib/server/api";

export const onRequestGet = handler((_req, _secret, params) => archive(params.day));
