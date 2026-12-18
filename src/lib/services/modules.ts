import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import type { ModuleStatus, Priority } from "@/generated/prisma/enums";

export interface ModuleFilters {
  search?: string;
  status?: ModuleStatus | "ALL";
  priority?: Priority | "ALL";
}

export async function getModulesList(filters: ModuleFilters = {}) {
  if (!isDatabaseConfigured()) {
    return null;
  }

  const search = filters.search?.trim();
  const status = filters.status && filters.status !== "ALL" ? filters.status : undefined;
  const priority = filters.priority && filters.priority !== "ALL" ? filters.priority : undefined;

  const [modules, users, releases] = await Promise.all([
    prisma.platformModule.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { code: { contains: search, mode: "insensitive" } },
                { shortDescription: { contains: search, mode: "insensitive" } },
                { purpose: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        owner: { select: { id: true, name: true, designation: true } },
        release: { select: { id: true, code: true, name: true } },
        _count: {
          select: {
            submodules: true,
            requirements: true,
            tasks: true,
            decisions: true,
          },
        },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
    prisma.release.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  return { modules, users, releases };
}

export async function getModuleDetail(idOrSlug: string) {
  if (!isDatabaseConfigured()) {
    return null;
  }

  const [mod, users, releases] = await Promise.all([
    prisma.platformModule.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: {
        owner: { select: { id: true, name: true, email: true, designation: true } },
        release: { select: { id: true, code: true, name: true, status: true } },
        submodules: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: {
            _count: { select: { tasks: true, requirements: true } },
          },
        },
        requirements: {
          orderBy: { createdAt: "desc" },
          include: {
            owner: { select: { id: true, name: true } },
            _count: { select: { tasks: true } },
          },
        },
        tasks: {
          orderBy: { createdAt: "desc" },
          include: {
            assignee: { select: { id: true, name: true } },
            submodule: { select: { id: true, name: true } },
          },
        },
        decisions: {
          orderBy: { decisionDate: "desc" },
          include: {
            owner: { select: { id: true, name: true } },
          },
        },
        activities: {
          take: 25,
          orderBy: { createdAt: "desc" },
          include: {
            actor: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
    prisma.release.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  if (!mod) return { module: null, users, releases };
  return { module: mod, users, releases };
}
