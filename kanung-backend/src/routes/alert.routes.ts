import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ACCESS } from "../services/access.js";
import { getEmailSettings, listAlerts, markAlertsSeen, saveEmailSettings, sendTestEmail } from "../services/alert.service.js";

const emailBody = z.object({
  alertEmails: z.array(z.email("Enter a valid email address").max(200)).max(5, "Up to 5 addresses"),
  saleEmailsOn: z.boolean(),
  lowStockEmailsOn: z.boolean().default(true),
  dailySummaryOn: z.boolean(),
  dailySummaryTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 20:00"),
});

// The back-office bell (every signed-in role; each sees its own kinds) and the Email settings page (admins).
export function alertRouter(config: AuthConfig): Router {
  const router = Router();
  router.get("/alerts", requireAuth(config), async (_req: Request, res: Response) => {
    res.json(await listAlerts(res.locals.user));
  });
  router.post("/alerts/seen", requireAuth(config), async (_req: Request, res: Response) => {
    await markAlertsSeen(res.locals.user.id);
    res.status(204).end();
  });

  const admin = [requireAuth(config), requireRole(...ACCESS.settings)];
  router.get("/settings/email", admin, async (_req: Request, res: Response) => {
    res.json(await getEmailSettings());
  });
  router.put("/settings/email", admin, validate({ body: emailBody }), async (req: Request, res: Response) => {
    res.json(await saveEmailSettings(req.body as z.infer<typeof emailBody>));
  });
  router.post("/settings/email/test", admin, async (_req: Request, res: Response) => {
    res.json(await sendTestEmail());
  });
  return router;
}
