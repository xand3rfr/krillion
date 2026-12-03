import { handler, today } from "../../lib/server/api";

export const onRequestGet = handler(() => today());
