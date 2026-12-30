"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Braces,
  Flag,
  Layers,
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
  TicketHierarchyBlueprint,
  TicketTaskLayer,
  TicketTemplateBlueprint,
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

const LAYER_META: Record<TicketTaskLayer, { label: string; triggerClass: string }> = {
  BE: { label: "Backend", triggerClass: "border-status-info/20 bg-status-info/10 text-status-info" },
  FE: { label: "Frontend", triggerClass: "border-brand/20 bg-brand/10 text-brand-text" },
  QA: {
    label: "QA / Testing",
    triggerClass: "border-status-success/20 bg-status-success/10 text-status-success",
  },
};

type HierarchyDraftKey = "epic" | "feature" | "story";

const HIERARCHY_LAYERS: {
  key: HierarchyDraftKey;
  label: string;
  hint: string;
  icon: typeof Flag;
  iconClass: string;
}[] = [
  {
    key: "epic",
    label: "Epic",
    hint: "Top-level goal",
    icon: Flag,
    iconClass: "border-brand/20 bg-brand/10 text-brand-text",
  },
  {
    key: "feature",
    label: "Feature",
    hint: "Capability grouping",
    icon: Layers,
    iconClass: "border-status-info/20 bg-status-info/10 text-status-info",
  },
  {
    key: "story",
    label: "User Story",
    hint: "User-facing value",
    icon: BookOpen,
    iconClass: "border-status-success/20 bg-status-success/10 text-status-success",
  },
];

const VARIABLE_HINTS: { token: string; label: string }[] = [
  { token: "{{title}}", label: "Title" },
  { token: "{{description}}", label: "Description / scope" },
];

interface TaskDraft {
  layer: TicketTaskLayer;
  titlePattern: string;
  descriptionPattern: string;
  effort: number;
  tags: string;
}

interface WorkItemDraft {
  titlePattern: string;
  descriptionPattern: string;
}

interface BlueprintDraft {
  epic: WorkItemDraft;
  feature: WorkItemDraft;
  story: WorkItemDraft;
  tasks: TaskDraft[];
}

type DraftMap = Partial<Record<RequirementTypeKey, BlueprintDraft>>;

function emptyBlueprintDraft(): BlueprintDraft {
  return {
    epic: { titlePattern: "", descriptionPattern: "" },
    feature: { titlePattern: "", descriptionPattern: "" },
    story: { titlePattern: "", descriptionPattern: "" },
    tasks: [],
  };
}

function hierarchyToDraft(item: TicketHierarchyBlueprint): WorkItemDraft {
  return {
    titlePattern: item.titlePattern,
    descriptionPattern: item.descriptionPattern,
  };
}

function toDraft(blueprint: TicketTemplateBlueprint): BlueprintDraft {
  return {
    epic: hierarchyToDraft(blueprint.epic),
    feature: hierarchyToDraft(blueprint.feature),
    story: hierarchyToDraft(blueprint.story),
    tasks: blueprint.tasks.map((task) => ({
      layer: task.layer,
      titlePattern: task.titlePattern,
      descriptionPattern: task.descriptionPattern,
      effort: task.effort,
      tags: task.tags.join(", "),
    })),
  };
}

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function hierarchyToPayload(item: WorkItemDraft): TicketHierarchyBlueprint {
  return {
    titlePattern: item.titlePattern.trim(),
    descriptionPattern: item.descriptionPattern.trim(),
  };
}

function toPayload(draft: BlueprintDraft): TicketTemplateBlueprint {
  return {
    epic: hierarchyToPayload(draft.epic),
    feature: hierarchyToPayload(draft.feature),
    story: hierarchyToPayload(draft.story),
    tasks: draft.tasks.map((task) => ({
      layer: task.layer,
      titlePattern: task.titlePattern.trim(),
      descriptionPattern: task.descriptionPattern.trim(),
      effort: task.effort,
      tags: parseTags(task.tags),
    })),
  };
}

function sameHierarchyDraft(draft: WorkItemDraft, item: TicketHierarchyBlueprint): boolean {
  return (
    draft.titlePattern === item.titlePattern &&
    draft.descriptionPattern === item.descriptionPattern
  );
}

function sameDrafts(draft: BlueprintDraft, blueprint: TicketTemplateBlueprint): boolean {
  if (
    !sameHierarchyDraft(draft.epic, blueprint.epic) ||
    !sameHierarchyDraft(draft.feature, blueprint.feature) ||
    !sameHierarchyDraft(draft.story, blueprint.story)
  ) {
    return false;
  }
  if (draft.tasks.length !== blueprint.tasks.length) return false;
  return draft.tasks.every(
    (task, index) =>
      task.layer === blueprint.tasks[index].layer &&
      task.titlePattern === blueprint.tasks[index].titlePattern &&
      task.descriptionPattern === blueprint.tasks[index].descriptionPattern &&
      task.effort === blueprint.tasks[index].effort &&
      task.tags === blueprint.tasks[index].tags.join(", "),
  );
}

function validationMessageFor(draft: BlueprintDraft): string | null {
  const hierarchy = [draft.epic, draft.feature, draft.story];
  if (
    hierarchy.some(
      (item) =>
        item.titlePattern.trim().length < 3 || item.descriptionPattern.trim().length < 3,
    )
  ) {
    return "Use a title and description of at least 3 characters for Epic, Feature & Story.";
  }
  const { tasks } = draft;
  if (tasks.length === 0) return "Add at least one task.";
  if (tasks.length > 12) return "A template can have at most 12 tasks.";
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
          res.templates.map((template) => [
            template.requirementType,
            toDraft(template.blueprint),
          ]),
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
  const activeDraft = drafts[activeType] ?? emptyBlueprintDraft();

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    if (pending.type !== activeType) {
      pendingFocusRef.current = null;
      return;
    }
    if (pending.index >= activeDraft.tasks.length) return;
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
  }, [activeDraft.tasks.length, activeType]);

  useEffect(() => {
    if (!flashTask) return;
    const timer = window.setTimeout(() => setFlashTask(null), 1600);
    return () => window.clearTimeout(timer);
  }, [flashTask]);

  const activeDirty = activeTemplate ? !sameDrafts(activeDraft, activeTemplate.blueprint) : false;
  const validationMessage = validationMessageFor(activeDraft);
  const pending = saving || resetting;
  const canSave = Boolean(activeTemplate) && activeDirty && !validationMessage && !pending;

  function updateActiveDraft(updater: (draft: BlueprintDraft) => BlueprintDraft) {
    setDrafts((prev) => ({
      ...prev,
      [activeType]: updater(prev[activeType] ?? emptyBlueprintDraft()),
    }));
  }

  function updateHierarchy(layer: HierarchyDraftKey, patch: Partial<WorkItemDraft>) {
    updateActiveDraft((draft) => {
      if (layer === "epic") return { ...draft, epic: { ...draft.epic, ...patch } };
      if (layer === "feature") return { ...draft, feature: { ...draft.feature, ...patch } };
      return { ...draft, story: { ...draft.story, ...patch } };
    });
  }

  function updateTask(index: number, patch: Partial<TaskDraft>) {
    updateActiveDraft((draft) => ({
      ...draft,
      tasks: draft.tasks.map((task, i) => (i === index ? { ...task, ...patch } : task)),
    }));
  }

  function addTask() {
    pendingFocusRef.current = { type: activeType, index: activeDraft.tasks.length };
    updateActiveDraft((draft) => ({
      ...draft,
      tasks: [
        ...draft.tasks,
        {
          layer: "FE",
          titlePattern: "New task for {{title}}",
          descriptionPattern: "Describe this task for {{title}}.\n\nScope: {{description}}",
          effort: 2,
          tags: "",
        },
      ],
    }));
  }

  function removeTask(index: number) {
    updateActiveDraft((draft) => ({
      ...draft,
      tasks: draft.tasks.filter((_, i) => i !== index),
    }));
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
      [activeType]: toDraft(res.template.blueprint),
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
      [activeType]: toDraft(res.template.blueprint),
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
      <DialogContent className="inset-x-0 mx-auto flex h-[820px] max-h-[94vh] w-full translate-x-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
        <DialogHeader className="relative shrink-0 overflow-hidden border-b border-border/60 bg-gradient-to-r from-brand/[0.06] via-transparent to-transparent px-6 py-3.5 pr-14">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand-text ring-1 ring-brand/15">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-base font-semibold tracking-tight">
                Ticket templates
              </DialogTitle>
              <DialogDescription className="text-xs">
                Customize the Epic, Feature, User Story, and task blueprints for each requirement
                type.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[220px_minmax(0,1fr)]">
          <nav className="flex gap-1.5 overflow-x-auto border-b border-border/60 bg-muted/20 p-2.5 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r">
            <p className="hidden px-2 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:block">
              Requirement types
            </p>
            {REQUIREMENT_TYPES.map((type) => {
              const template = templates.find((item) => item.requirementType === type.value);
              const draft = drafts[type.value];
              const dirty = Boolean(template && draft && !sameDrafts(draft, template.blueprint));
              const active = activeType === type.value;
              return (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => setActiveType(type.value)}
                  className={cn(
                    "flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-all sm:w-full",
                    active
                      ? "bg-card font-semibold text-foreground shadow-sm ring-1 ring-border"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 shrink-0 rounded-full transition-colors",
                      active ? "bg-brand" : "bg-border",
                    )}
                  />
                  <span className="flex-1 truncate">{type.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {dirty && (
                      <span
                        title="Unsaved changes"
                        className="h-1.5 w-1.5 rounded-full bg-status-warning"
                      />
                    )}
                    {template?.isCustomized && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                          active
                            ? "bg-brand/10 text-brand-text"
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
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 pb-3 pt-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <h3 className="text-base font-semibold tracking-tight text-foreground">
                      {activeTemplate.label}
                    </h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {activeDraft.tasks.length} task{activeDraft.tasks.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <div
                      title="Variables are replaced with requirement values when tickets are generated."
                      className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
                    >
                      <Braces className="h-3.5 w-3.5 shrink-0 text-brand-text" />
                      {VARIABLE_HINTS.map((variable) => (
                        <span key={variable.token} className="inline-flex items-center gap-1.5">
                          <code className="rounded-md border border-border/70 bg-background px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground shadow-sm">
                            {variable.token}
                          </code>
                          <span className="hidden sm:inline">{variable.label}</span>
                        </span>
                      ))}
                    </div>
                    {activeTemplate.isCustomized && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => void handleReset()}
                        className="h-7 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        {resetting ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Reset to default
                      </Button>
                    )}
                  </div>
                </div>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 pb-5">
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        Hierarchy templates
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Epic → Feature → User Story · tasks attach under the story
                      </p>
                    </div>
                    <div>
                      {HIERARCHY_LAYERS.map(
                        ({ key, label, hint, icon: Icon, iconClass }, layerIndex) => (
                          <div key={key} className="relative flex gap-3 pb-2.5 last:pb-0">
                            <div className="relative flex w-8 shrink-0 justify-center">
                              {layerIndex < HIERARCHY_LAYERS.length - 1 && (
                                <span className="absolute -bottom-2.5 left-1/2 top-8 w-px -translate-x-1/2 bg-border" />
                              )}
                              <span
                                className={cn(
                                  "relative z-10 flex h-8 w-8 items-center justify-center rounded-full border shadow-sm",
                                  iconClass,
                                )}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                            </div>
                            <div className="min-w-0 flex-1 rounded-xl border border-border/70 bg-card p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                              <div className="grid gap-3 lg:grid-cols-[124px_minmax(0,1fr)]">
                                <div className="min-w-0 pt-0.5">
                                  <p className="text-[13px] font-semibold text-foreground">
                                    {label}
                                  </p>
                                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                    {hint}
                                  </p>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
                                  <div className="min-w-0 space-y-1">
                                    <Label
                                      htmlFor={`ticket-${key}-title`}
                                      className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
                                    >
                                      Title
                                    </Label>
                                    <Input
                                      id={`ticket-${key}-title`}
                                      value={activeDraft[key].titlePattern}
                                      onChange={(e) =>
                                        updateHierarchy(key, { titlePattern: e.target.value })
                                      }
                                      placeholder="{{title}}"
                                      className="h-9 rounded-lg bg-background text-sm"
                                    />
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <Label
                                      htmlFor={`ticket-${key}-description`}
                                      className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
                                    >
                                      Description
                                    </Label>
                                    <Textarea
                                      id={`ticket-${key}-description`}
                                      rows={2}
                                      value={activeDraft[key].descriptionPattern}
                                      onChange={(e) =>
                                        updateHierarchy(key, {
                                          descriptionPattern: e.target.value,
                                        })
                                      }
                                      placeholder="{{description}}"
                                      className="min-h-[60px] resize-y rounded-lg bg-background text-xs leading-relaxed"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  </section>

                  <section className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Tasks
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Generated under the User Story · at least one required
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={addTask}
                        disabled={pending}
                        className="h-8 rounded-lg bg-card text-xs"
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Add task
                      </Button>
                    </div>

                    <div className="space-y-2.5 rounded-2xl border border-border/60 bg-muted/25 p-2.5">
                    {activeDraft.tasks.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/70 px-4 py-10 text-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 text-brand-text">
                          <Plus className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-[13px] font-medium text-foreground">No tasks yet</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Add at least one task to save this blueprint.
                          </p>
                        </div>
                        <Button type="button" size="sm" variant="outline" onClick={addTask}>
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          Add task
                        </Button>
                      </div>
                    ) : (
                      activeDraft.tasks.map((task, index) => (
                        <div
                          key={index}
                          id={`ticket-task-card-${index}`}
                          className={cn(
                            "space-y-3 rounded-xl border bg-card p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all",
                            flashTask?.type === activeType && flashTask.index === index
                              ? "border-brand/50 bg-brand/[0.03] ring-2 ring-brand/20"
                              : "border-border/70 hover:border-foreground/15",
                          )}
                        >
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-[11px] font-semibold text-muted-foreground">
                              {index + 1}
                            </span>
                            <Select
                              value={task.layer}
                              onValueChange={(value) =>
                                updateTask(index, { layer: value as TicketTaskLayer })
                              }
                            >
                              <SelectTrigger
                                className={cn(
                                  "h-8 w-[132px] rounded-lg text-xs font-semibold",
                                  LAYER_META[task.layer].triggerClass,
                                )}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="BE">{LAYER_META.BE.label}</SelectItem>
                                <SelectItem value="FE">{LAYER_META.FE.label}</SelectItem>
                                <SelectItem value="QA">{LAYER_META.QA.label}</SelectItem>
                              </SelectContent>
                            </Select>

                            <div className="ml-auto flex items-center gap-1.5">
                              <div
                                title="Estimated effort points stored on the generated task ticket"
                                className="flex h-8 items-center overflow-hidden rounded-lg border border-border/70 bg-background"
                              >
                                <span className="px-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                  Pts
                                </span>
                                <input
                                  aria-label="Effort points"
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
                                  className="h-full w-11 border-l border-border/70 bg-transparent px-1 text-center text-xs font-semibold text-foreground outline-none [appearance:textfield] focus:bg-muted/40 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                />
                              </div>
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                aria-label="Remove task"
                                onClick={() => removeTask(index)}
                                className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]">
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
                              className="min-h-[64px] rounded-lg bg-background text-xs leading-relaxed"
                            />
                          </div>
                        </div>
                      ))
                    )}
                    </div>

                    {activeDraft.tasks.length > 0 && (
                      <button
                        type="button"
                        onClick={addTask}
                        disabled={pending}
                        className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-card/70 px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:bg-brand/5 hover:text-brand-text disabled:pointer-events-none disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" />
                        Add another task
                      </button>
                    )}
                  </section>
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
              <span className="inline-flex items-center gap-1.5 rounded-full bg-status-warning/10 px-2.5 py-1 text-[11px] font-medium text-status-warning">
                <span className="h-1.5 w-1.5 rounded-full bg-status-warning" />
                Unsaved changes
              </span>
            ) : activeTemplate?.isCustomized ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-status-success/10 px-2.5 py-1 text-[11px] font-medium text-status-success">
                <span className="h-1.5 w-1.5 rounded-full bg-status-success" />
                Saved custom template
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
                Using built-in defaults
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
              className="h-9 rounded-xl px-4 text-[13px] shadow-sm"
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
