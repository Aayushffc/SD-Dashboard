import { connection } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export async function getRoadmapData() {
  await connection();
  if (!isDatabaseConfigured()) {
    return null;
  }

  const [releases, allModules] = await Promise.all([
    prisma.release.findMany({
      orderBy: [{ sortOrder: "asc" }, { targetDate: "asc" }],
      include: {
        modules: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            progress: true,
          },
        },
        milestones: {
          orderBy: [{ sortOrder: "asc" }, { targetDate: "asc" }],
          include: {
            _count: { select: { tasks: true } },
          },
        },
      },
    }),
    prisma.platformModule.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        releaseId: true,
      },
    }),
  ]);

  return { releases, allModules };
}
