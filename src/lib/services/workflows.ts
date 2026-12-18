import { connection } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export async function getWorkflowsData() {
  await connection();
  if (!isDatabaseConfigured()) {
    return null;
  }

  const [workflows, modules, users] = await Promise.all([
    prisma.workflowProcess.findMany({
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: {
        module: { select: { id: true, code: true, name: true } },
        owner: { select: { id: true, name: true } },
      },
    }),
    prisma.platformModule.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return { workflows, modules, users };
}
