import { connection } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export async function getTasksWorkspaceData() {
  await connection();
  if (!isDatabaseConfigured()) {
    return null;
  }

  const [tasks, modules, requirements, milestones, users] = await Promise.all([
    prisma.task.findMany({
      orderBy: [{ createdAt: "desc" }],
      include: {
        module: { select: { id: true, code: true, name: true } },
        submodule: { select: { id: true, name: true, moduleId: true } },
        requirement: { select: { id: true, code: true, title: true } },
        milestone: {
          select: {
            id: true,
            title: true,
            release: { select: { id: true, code: true } },
          },
        },
        assignee: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.platformModule.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        submodules: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, name: true, moduleId: true },
        },
      },
    }),
    prisma.requirement.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, title: true, moduleId: true },
    }),
    prisma.milestone.findMany({
      orderBy: [{ release: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      select: {
        id: true,
        title: true,
        release: { select: { id: true, code: true } },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return { tasks, modules, requirements, milestones, users };
}
