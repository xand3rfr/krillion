import { handler, unlimited } from "../../lib/server/api";

export const onRequestPost = handler(unlimited);
