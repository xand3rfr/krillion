import { handler } from "../../lib/server/api";
import { roomGet, roomPost } from "../../lib/server/rooms";

export const onRequestGet = handler((req, secret, _p, env) => roomGet(req, secret, env.DB));
export const onRequestPost = handler((req, secret, _p, env) => roomPost(req, secret, env.DB));
