"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/shared/floating-toast";
import {
  getTicketTemplatesAction,
  resetTicketTemplateAction,
  saveTicketTemplateAction,
} from "@/lib/actions/operations";
import type {
  RequirementTypeKey,
  TicketTaskBlueprint,
  TicketTaskLayer,
  TicketTemplateDefinition,
} from "@/lib/services/operations";
import { cn } from "@/lib/utils";

const REQUIREMENT_TYPES: { value: RequirementTypeKey; label: string }[] = [
  { value: "FUNCTIONAL", label: "Functional" },
  { value: "NON_FUNCTIONAL", label: "Non-Functional" },
  { value: "TECHNICAL", label: "Technical" },
  { value: "SECURITY", label: "Security" },
  { value: "INFRASTRUCTURE", label: "Infrastructure" },
  { value: "INTEGRATION", label: "Integration" },
  { value: "UX_UI", label: "UX / UI" },
];

interface TaskDraft {
  layer: TicketTaskLayer;
  titlePattern: string;
  descriptionPattern: string;
  effort: number;
  tags: string;
}

type DraftMap = Partial<Record<RequirementTypeKey, TaskDraft[]>>;

function toDraft(tasks: TicketTaskBlueprint[]): TaskDraft[] {
  return tasks.map((task) => ({
    layer: task.layer,
    titlePattern: task.titlePattern,
    descriptionPattern: task.descriptionPattern,
    effort: task.effort,
    tags: task.tags.join(", "),
  }));
}

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function toPayload(drafts: TaskDraft[]): TicketTaskBlueprint[] {
  return drafts.map((draft) => ({
    layer: draft.layer,
    titlePattern: draft.titlePattern.trim(),
    descriptionPattern: draft.descriptionPattern.trim(),
    effort: draft.effort,
    tags: parseTags(draft.tags),
  }));
}

function sameDrafts(drafts: TaskDraft[], tasks: TicketTaskBlueprint[]): boolean {
  if (drafts.length !== tasks.length) return false;
  return drafts.every(
    (draft, index) =>
      draft.layer === tasks[index].layer &&
      draft.titlePattern === tasks[index].titlePattern &&
      draft.descriptionPattern === tasks[index].descriptionPattern &&
      draft.effort === tasks[index].effort &&
      draft.tags === tasks[index].tags.join(", "),
  );
}

function validationMessageFor(tasks: TaskDraft[]): string | null {
  if (tasks.length === 0) return "Add at least one task.";
  if (tasks.length > 12) return "A template can have at most 12 tasks.";
  if (!tasks.some((task) => task.layer === "FE")) return "Template must include at least one FE task.";
  if (
    tasks.some(
      (task) =>
        task.titlePattern.trim().length < 3 ||
        task.descriptionPattern.trim().length < 3 ||
        !Number.isInteger(task.effort) ||
        task.effort < 1 ||
        task.effort > 40,
    )
  ) {
    return "Use a title and description of at least 3 characters; effort must be 1–40.";
  }
  if (tasks.some((task) => parseTags(task.tags).length > 8)) {
    return "Use at most 8 tags per task.";
  }
  return null;
}

export function TicketTemplateEditor({
  open,
  onOpenChange,
  initialRequirementType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialRequirementType: RequirementTypeKey;
}) {
  const toast = useToast();
  const [templates, setTemplates] = useState<TicketTemplateDefinition[]>([]);
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [activeType, setActiveType] = useState<RequirementTypeKey>(initialRequirementType);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [flashTask, setFlashTask] = useState<{
    type: RequirementTypeKey;
    index: number;
  } | null>(null);
  const pendingFocusRef = useRef<{ type: RequirementTypeKey; index: number } | null>(null);

  const applyTemplatesResult = useCallback(
    (res: Awaited<ReturnType<typeof getTicketTemplatesAction>>) => {
      if (!res.ok) {
        setLoadError(res.error);
        setLoading(false);
        return;
      }
      setLoadError(null);
      setTemplates(res.templates);
      setDrafts(
        Object.fromEntries(
          res.templates.map((template) => [template.requirementType, toDraft(template.tasks)]),
        ) as DraftMap,
      );
      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    getTicketTemplatesAction().then((res) => {
      if (active) applyTemplatesResult(res);
    });
    return () => {
      active = false;
    };
  }, [applyTemplatesResult]);

  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    getTicketTemplatesAction().then(applyTemplatesResult);
  }

  const activeTemplate = templates.find((template) => template.requirementType === activeType);
  const activeDraft = drafts[activeType] ?? [];

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    if (pending.type !== activeType) {
      pendingFocusRef.current = null;
      return;
    }
    if (pending.index >= activeDraft.length) return;
    pendingFocusRef.current = null;
    const frame = window.requestAnimationFrame(() => {
      const card = document.getElementById(`ticket-task-card-${pending.index}`);
      card?.scrollIntoView({ behavior: "smooth", block: "center" });
      const titleInput = document.getElementById(`ticket-task-title-${pending.index}`);
      if (titleInput instanceof HTMLInputElement) {
        titleInput.focus({ preventScroll: true });
        titleInput.select();
      }
      setFlashTask({ type: pending.type, index: pending.index });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeDraft.length, activeType]);

  useEffect(() => {
    if (!flashTask) return;
    const timer = window.setTimeout(() => setFlashTask(null), 1600);
    return () => window.clearTimeout(timer);
  }, [flashTask]);
  const activeDirty = activeTemplate ? !sameDrafts(activeDraft, activeTemplate.tasks) : false;
  const validationMessage = validationMessageFor(activeDraft);
  const pending = saving || resetting;
  const canSave = Boolean(activeTemplate) && activeDirty && !validationMessage && !pending;

  function updateActiveDraft(updater: (tasks: TaskDraft[]) => TaskDraft[]) {
    setDrafts((prev) => ({
      ...prev,
      [activeType]: updater(prev[activeType] ?? []),
    }));
  }

  function updateTask(index: number, patch: Partial<TaskDraft>) {
    updateActiveDraft((tasks) =>
      tasks.map((task, i) => (i === index ? { ...task, ...patch } : task)),
    );
  }

  function addTask() {
    pendingFocusRef.current = { type: activeType, index: activeDraft.length };
    updateActiveDraft((tasks) => [
      ...tasks,
      {
        layer: "BE",
        titlePattern: "New task for {{title}}",
        descriptionPattern: "Describe this task for {{title}}.\n\nScope: {{description}}",
        effort: 2,
        tags: "",
      },
    ]);
  }

  function removeTask(index: number) {
    updateActiveDraft((tasks) => tasks.filter((_, i) => i !== index));
  }

  function moveTask(index: number, direction: -1 | 1) {
    updateActiveDraft((tasks) => {
      const target = index + direction;
      if (target < 0 || target >= tasks.length) return tasks;
      const next = [...tasks];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function handleSave() {
    if (!activeTemplate || !canSave) return;
    setSaving(true);
    const res = await saveTicketTemplateAction(activeType, toPayload(activeDraft));
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setTemplates((prev) =>
      prev.map((template) =>
        template.requirementType === activeType ? res.template : template,
      ),
    );
    setDrafts((prev) => ({
      ...prev,
      [activeType]: toDraft(res.template.tasks),
    }));
    toast.success(`${res.template.label} template saved.`);
  }

  async function handleReset() {
    if (!activeTemplate || pending) return;
    setResetting(true);
    const res = await resetTicketTemplateAction(activeType);
    setResetting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setTemplates((prev) =>
      prev.map((template) =>
        template.requirementType === activeType ? res.template : template,
      ),
    );
    setDrafts((prev) => ({
      ...prev,
      [activeType]: toDraft(res.template.tasks),
    }));
    toast.success(`${res.template.label} template reset to default.`);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="inset-x-0 mx-auto flex h-[720px] max-h-[92vh] w-full translate-x-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="relative shrink-0 overflow-hidden border-b border-border/60 bg-gradient-to-r from-brand/[0.05] via-transparent to-transparent px-6 py-4 pr-14">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand-text">
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-lg font-semibold tracking-tight">
                  Ticket templates
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Edit the task blueprints used for deterministic generation.
                </DialogDescription>
              </div>
            </div>
            <div className="hidden items-center gap-1.5 lg:flex">
              {["{{title}}", "{{description}}", "{{code}}"].map((placeholder) => (
                <code
                  key={placeholder}
                  className="rounded-md border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                >
                  {placeholder}
                </code>
              ))}
            </div>
          </div>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)]">
          <nav className="flex gap-1 overflow-x-auto border-b border-border/60 bg-muted/15 p-2 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r sm:p-3">
            {REQUIREMENT_TYPES.map((type) => {
              const template = templates.find((item) => item.requirementType === type.value);
              const draft = drafts[type.value];
              const dirty = Boolean(template && draft && !sameDrafts(draft, template.tasks));
              const active = activeType === type.value;
              return (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => setActiveType(type.value)}
                  className={cn(
                    "flex shrink-0 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] transition-colors sm:w-full",
                    active
                      ? "bg-brand/10 font-semibold text-brand-text"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span className="truncate">{type.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {dirty && <span className="h-1.5 w-1.5 rounded-full bg-status-warning" />}
                    {template?.isCustomized && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                          active
                            ? "bg-brand/15 text-brand-text"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        Custom
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="flex min-h-0 min-w-0 flex-col">
            {loading ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <p className="text-xs">Loading templates…</p>
              </div>
            ) : loadError ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <AlertCircle className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">Could not load templates</p>
                  <p className="mt-1 text-xs text-muted-foreground">{loadError}</p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={retryLoad}>
                  Try again
                </Button>
              </div>
            ) : activeTemplate ? (
              <>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border/60 px-6 py-3.5">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground">
                      {activeTemplate.label} blueprint
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {activeDraft.length} task{activeDraft.length === 1 ? "" : "s"} · at least one
                      Frontend task required
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeTemplate.isCustomized && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => void handleReset()}
                        className="h-8 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                      >
                        {resetting ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Reset to default
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={addTask}
                      disabled={pending}
                      className="h-8 rounded-lg text-xs"
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Add task
                    </Button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-5">
                  {activeDraft.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-12 text-center">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <Plus className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-[13px] font-medium text-foreground">No tasks yet</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Add at least one Frontend task to save this template.
                        </p>
                      </div>
                      <Button type="button" size="sm" variant="outline" onClick={addTask}>
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Add task
                      </Button>
                    </div>
                  ) : (
                    activeDraft.map((task, index) => (
                      <div
                        key={index}
                        id={`ticket-task-card-${index}`}
                        className={cn(
                          "space-y-3 rounded-2xl border bg-card p-4 transition-all",
                          flashTask?.type === activeType && flashTask.index === index
                            ? "border-brand/50 bg-brand/[0.03] ring-2 ring-brand/20"
                            : "border-border",
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-[11px] font-semibold text-muted-foreground">
                            {index + 1}
                          </span>
                          <Select
                            value={task.layer}
                            onValueChange={(value) =>
                              updateTask(index, { layer: value as TicketTaskLayer })
                            }
                          >
                            <SelectTrigger className="h-8 w-[128px] rounded-lg bg-background text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="BE">Backend</SelectItem>
                              <SelectItem value="FE">Frontend</SelectItem>
                              <SelectItem value="QA">QA / Testing</SelectItem>
                            </SelectContent>
                          </Select>

                          <div className="ml-auto flex items-center gap-1.5">
                            <Label
                              htmlFor={`ticket-task-effort-${index}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Effort
                            </Label>
                            <Input
                              id={`ticket-task-effort-${index}`}
                              type="number"
                              min={1}
                              max={40}
                              value={task.effort}
                              onChange={(e) =>
                                updateTask(index, {
                                  effort: Math.max(
                                    1,
                                    Math.min(40, Number(e.target.value) || 1),
                                  ),
                                })
                              }
                              className="h-8 w-16 rounded-lg bg-background px-2 text-center text-xs"
                            />
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Move task up"
                              disabled={index === 0}
                              onClick={() => moveTask(index, -1)}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Move task down"
                              disabled={index === activeDraft.length - 1}
                              onClick={() => moveTask(index, 1)}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label="Remove task"
                              onClick={() => removeTask(index)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
                          <div className="min-w-0 space-y-1.5">
                            <Label
                              htmlFor={`ticket-task-title-${index}`}
                              className="text-[11px] font-medium text-muted-foreground"
                            >
                              Title template
                            </Label>
                            <Input
                              id={`ticket-task-title-${index}`}
                              value={task.titlePattern}
                              onChange={(e) =>
                                updateTask(index, { titlePattern: e.target.value })
                              }
                              placeholder="e.g. Build UI for {{title}}"
                              className="h-9 rounded-lg bg-background text-sm"
                            />
                          </div>
                          <div className="min-w-0 space-y-1.5">
                            <Label
                              htmlFor={`ticket-task-tags-${index}`}
                              className="text-[11px] font-medium text-muted-foreground"
                            >
                              Tags
                            </Label>
                            <Input
                              id={`ticket-task-tags-${index}`}
                              value={task.tags}
                              onChange={(e) => updateTask(index, { tags: e.target.value })}
                              placeholder="frontend, ui"
                              className="h-9 rounded-lg bg-background text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label
                            htmlFor={`ticket-task-description-${index}`}
                            className="text-[11px] font-medium text-muted-foreground"
                          >
                            Description template
                          </Label>
                          <Textarea
                            id={`ticket-task-description-${index}`}
                            rows={2}
                            value={task.descriptionPattern}
                            onChange={(e) =>
                              updateTask(index, { descriptionPattern: e.target.value })
                            }
                            placeholder="e.g. Implement the UI for {{title}}.\n\nScope: {{description}}"
                            className="min-h-[68px] rounded-lg bg-background text-xs leading-relaxed"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>

        <DialogFooter className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-6 py-3.5 sm:flex-nowrap sm:justify-between">
          <div className="min-w-0 text-xs">
            {loading ? (
              <span className="text-muted-foreground">Loading…</span>
            ) : activeDirty && validationMessage ? (
              <span className="flex items-center gap-1.5 text-destructive">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {validationMessage}
              </span>
            ) : activeDirty ? (
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-status-warning" />
                Unsaved changes
              </span>
            ) : (
              <span className="text-muted-foreground">
                {activeTemplate?.isCustomized ? "Saved custom template" : "Using built-in defaults"}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => onOpenChange(false)}
              className="h-9 rounded-xl px-3.5 text-[13px] text-muted-foreground hover:text-foreground"
            >
              Close
            </Button>
            <Button
              type="button"
              disabled={!canSave}
              onClick={() => void handleSave()}
              className="h-9 rounded-xl px-4 text-[13px]"
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              Save template
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
