// 라우트 핸들러 공용 감싸기: 컨텍스트를 만들고 오류를 형식에 맞춰 돌려준다.
import { getCtx, type Ctx } from "./ctx";
import { fail, failPay } from "./http";

export function handle<P = Record<string, string>>(
  fn: (ctx: Ctx, req: Request, params: P) => Promise<Response> | Response,
  opts: { solanaPay?: boolean } = {},
) {
  return async (req: Request, info: { params: Promise<P> }) => {
    try {
      const ctx = getCtx();
      return await fn(ctx, req, await info.params);
    } catch (e) {
      return opts.solanaPay ? failPay(e) : fail(e);
    }
  };
}
