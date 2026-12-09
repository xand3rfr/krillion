import { handler, submit } from "../../lib/server/api";

export const onRequestPost = handler((req, secret, _p, env) => submit(req, secret, env));
