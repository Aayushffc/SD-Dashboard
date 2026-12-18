import { prisma } from "@/lib/prisma";
import type { ActivityAction } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";

export async function logActivity(params: {
  action: ActivityAction;
  entityType: string;
  entityId: string;
  entityTitle: string;
  summary: string;
  moduleId?: string | null;
  actorId?: string | null;
  metadata?: Prisma.InputJsonValue;
}) {
  try {
    await prisma.activityLog.create({
      data: {
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        entityTitle: params.entityTitle,
        summary: params.summary,
        moduleId: params.moduleId ?? null,
        actorId: params.actorId ?? null,
        metadata: params.metadata,
      },
    });
  } catch (err) {
    console.error("Failed to record activity log:", err);
  }
}
