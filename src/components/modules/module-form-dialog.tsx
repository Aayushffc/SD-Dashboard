"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createModuleAction, updateModuleAction } from "@/lib/actions/modules";
import { MODULE_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/constants";
import type { ModuleStatus, Priority } from "@/generated/prisma/enums";

export interface ModuleFormInitialData {
  id?: string;
  code: string;
  name: string;
  shortDescription: string;
  description: string;
  purpose: string;
  objectives?: string | null;
  status: ModuleStatus;
  priority: Priority;
  progress: number;
  ownerId?: string | null;
  releaseId?: string | null;
}

interface ModuleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData?: ModuleFormInitialData;
  users: { id: string; name: string }[];
  releases?: { id: string; code: string; name: string }[];
}

export function ModuleFormDialog({
  open,
  onOpenChange,
  initialData,
  users,
  releases = [],
}: ModuleFormDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(initialData?.id);

  const [code, setCode] = useState(initialData?.code ?? "");
  const [name, setName] = useState(initialData?.name ?? "");
  const [shortDescription, setShortDescription] = useState(initialData?.shortDescription ?? "");
  const [purpose, setPurpose] = useState(initialData?.purpose ?? "");
  const [description, setDescription] = useState(initialData?.description ?? "");
  const [objectives, setObjectives] = useState(initialData?.objectives ?? "");
  const [status, setStatus] = useState<ModuleStatus>(initialData?.status ?? "PLANNED");
  const [priority, setPriority] = useState<Priority>(initialData?.priority ?? "MEDIUM");
  const [progress, setProgress] = useState<string>(String(initialData?.progress ?? 0));
  const [ownerId, setOwnerId] = useState<string>(initialData?.ownerId ?? "NONE");
  const [releaseId, setReleaseId] = useState<string>(initialData?.releaseId ?? "NONE");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const payload = {
        code,
        name,
        shortDescription,
        purpose,
        description,
        objectives: objectives || null,
        status,
        priority,
        progress: Number(progress) || 0,
        ownerId: ownerId === "NONE" ? null : ownerId,
        releaseId: releaseId === "NONE" ? null : releaseId,
      };

      const res = isEditing && initialData?.id
        ? await updateModuleAction(initialData.id, payload)
        : await createModuleAction(payload);

      if (!res.ok) {
        setError(res.error);
        return;
      }

      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Platform Module" : "Add Platform Module"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update module metadata, status, ownership, and objectives."
              : "Define a new Engineering Operations Platform module."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="mod-code">Module Code</Label>
              <Input
                id="mod-code"
                placeholder="MOD-G"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="mod-name">Module Name</Label>
              <Input
                id="mod-name"
                placeholder="e.g., Incident & On-Call Operations"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mod-short">Short Description</Label>
            <Input
              id="mod-short"
              placeholder="One-line summary displayed in module cards"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mod-purpose">Purpose</Label>
            <Input
              id="mod-purpose"
              placeholder="Core problem this module solves"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mod-desc">Detailed Description</Label>
            <Textarea
              id="mod-desc"
              rows={3}
              placeholder="Detailed scope and operational role of this module"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mod-obj">Objectives (optional)</Label>
            <Textarea
              id="mod-obj"
              rows={2}
              placeholder="Key measurable goals"
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as ModuleStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(MODULE_STATUS_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mod-progress">Progress (%)</Label>
              <Input
                id="mod-progress"
                type="number"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Owner</Label>
              <Select value={ownerId} onValueChange={setOwnerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Unassigned</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Target Release</Label>
              <Select value={releaseId} onValueChange={setReleaseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Unassigned</SelectItem>
                  {releases.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Create Module"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
