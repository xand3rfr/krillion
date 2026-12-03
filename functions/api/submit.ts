import { handler, submit } from "../../lib/server/api";

export const onRequestPost = handler(submit);
