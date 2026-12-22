import { Router } from "express";
import type { AuthConfig } from "../middleware/auth.js";
import { accountRouter } from "./account.routes.js";
import { authRouter } from "./auth.routes.js";
import { healthRouter } from "./health.routes.js";
import { productRouter } from "./product.routes.js";
import { shopRouter } from "./shop.routes.js";
import { stockRouter } from "./stock.routes.js";
import { posRouter } from "./pos.routes.js";
import { staffRouter } from "./staff.routes.js";
import { orderRouter } from "./order.routes.js";
import { appearanceRouter } from "./appearance.routes.js";
import { reportRouter } from "./report.routes.js";
import { alertRouter } from "./alert.routes.js";
import { discountRouter } from "./discount.routes.js";

// Feature routers are added here as they are built (products, orders, stock, ...).
export function apiRouter(deps: { pingDatabase: () => Promise<void>; uploadDir: string; proofDir: string; clientUrl: string } & AuthConfig): Router {
  const router = Router();
  router.use(healthRouter(deps.pingDatabase));
  const auth = { jwtSecret: deps.jwtSecret, secureCookie: deps.secureCookie };
  router.use(authRouter({ ...auth, clientUrl: deps.clientUrl }));
  router.use(accountRouter({ ...auth, clientUrl: deps.clientUrl }));
  router.use(shopRouter());
  router.use(staffRouter(auth));
  router.use(stockRouter(auth));
  router.use(posRouter(auth));
  router.use(orderRouter({ ...auth, proofDir: deps.proofDir }));
  router.use(appearanceRouter(auth));
  router.use(reportRouter(auth));
  router.use(alertRouter(auth));
  router.use(discountRouter(auth));
  router.use(productRouter({ ...auth, uploadDir: deps.uploadDir }));
  return router;
}
