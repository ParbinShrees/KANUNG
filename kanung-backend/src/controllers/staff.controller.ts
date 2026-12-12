import type { Role } from "@prisma/client";
import type { Request, Response } from "express";
import { createStaff, listStaff, setStaffPassword, updateStaff } from "../services/staff.service.js";

export async function listStaffHandler(_req: Request, res: Response) {
  res.json({ items: await listStaff() });
}

export async function createStaffHandler(req: Request, res: Response) {
  res.status(201).json(await createStaff(req.body as { name: string; email: string; password: string; role: Role }));
}

export async function setStaffPasswordHandler(req: Request, res: Response) {
  const { id } = res.locals.params as { id: string };
  res.json(await setStaffPassword(res.locals.user.id, id, (req.body as { password: string }).password));
}

export async function updateStaffHandler(req: Request, res: Response) {
  const { id } = res.locals.params as { id: string };
  res.json(await updateStaff(id, req.body as { role?: Role; active?: boolean }));
}
