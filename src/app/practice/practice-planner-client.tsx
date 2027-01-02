"use client";
import { useClientReady } from "@/hooks/use-client-ready";
import { PracticeSequence } from "./practice-sequence";

import Image from "next/image";
import { PageHeader } from "@/components/premium";
import { usePracticeSaveContext } from "./use-practice-save-context";
import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  ChevronRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  Minus,
  Plus,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Timer,
  Upload,
  WandSparkles,
} from "lucide-react";

import {
  abandonPracticePlanAction,
  generatePracticePlanAction,
  linkPracticePlanSessionAction,
  saveAndStartPracticePlanAction,
  savePracticePlanAction,
  startPracticePlanAction,
} from "@/app/practice/actions";
import { OperationStepper, type OperationStep } from "@/components/app/operation-stepper";
import {
  DesktopTableWorkbenchControls,
  type DesktopSavedViewSuggestion,
  type DesktopWorkbenchColumn,
} from "@/components/app/desktop-workbench";
import { AppEmptyState } from "@/components/app/app-empty-state";
import { ResponsiveDetailPanel } from "@/components/app/responsive-detail-panel";
import { DataTableFrame } from "@/components/premium";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerClose,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  GeneratePracticePlanOptions,
  PracticeBlock,
  PracticeComparison,
  PracticeEnergyLevel,
  PracticeFacilityOptions,
  PracticeIntent,
  PracticeImportOption,
  PracticeLatestSessionReview,
  PracticePlan,
  PracticePlannerContext,
  PracticeScore,
  PracticeSessionType,
  PracticeTemplateView,
  SavedPracticePlan,
} from "@/lib/practice-planner";
import {
  buildPracticeFocusSummary,
  compactPracticeBlockRow,
  practiceDecisionResultLabel,
  practiceScoredBlockIds,
  scoredFromLabel,
  summarizePracticeImportControl,
  summarizePracticeOutcome,
  type PracticeBlockImportStatus,
} from "@/lib/practice-planner-view";
import { cn } from "@/lib/utils";
import { PracticeSourceEvidence } from "@/components/app/practice-source-evidence";

type PracticePlannerClientProps = {
  goalId?: string;
  context: PracticePlannerContext;
  initialPlan: PracticePlan;
  savedPlans: SavedPracticePlan[];
  templates: PracticeTemplateView[];
  importOptions: PracticeImportOption[];
  latestSessionReview: PracticeLatestSessionReview | null;
  initialOptions: GeneratePracticePlanOptions;
};

type PracticeDrillSuggestion = Pick<
  PracticeBlock,
  "type" | "title" | "purpose" | "drill" | "successTarget" | "recordPrompt" | "scoringRules"
> & {
  id: string;
  label: string;
  clubs?: string[];
  source: "original" | "alternative";
};

type PracticeDrillOptionsByBlock = Record<string, PracticeDrillSuggestion[]>;

type PracticePlannerOutcome = {
  message: string;
  status: "error" | "success";
};

type CanvasTextOptions = {
  x: number;
  y: number;
  maxWidth: number;
  lineHeight: number;
  maxLines?: number;
  font: string;
  color: string;
};

const sessionTypes: Array<{ value: PracticeSessionType; label: string }> = [
  { value: "range", label: "Range" },
  { value: "short_game", label: "Short game" },
  { value: "speed", label: "Speed" },
  { value: "putting", label: "Putting" },
  { value: "course_warmup", label: "Warm-up" },
  { value: "mixed", label: "Mixed" },
];

const ballCounts = [30, 50, 80, 100, 120];
const timeOptions = [20, 30, 45, 60];
const energyOptions: Array<{ value: PracticeEnergyLevel; label: string }> = [
  { value: "fresh", label: "Fresh" },
  { value: "normal", label: "Normal" },
  { value: "tired", label: "Tired" },
  { value: "niggle", label: "Managing a niggle" },
];
const intentOptions: Array<{ value: PracticeIntent; label: string }> = [
  { value: "scoring", label: "Recommended" },
  { value: "confidence", label: "Confidence" },
  { value: "latest_weakness", label: "Latest weakness" },
  { value: "round_preparation", label: "Round prep" },
  { value: "distance_mapping", label: "Distance mapping" },
  { value: "speed", label: "Speed" },
];

const practiceBlockColumns: DesktopWorkbenchColumn[] = [
  { id: "block", label: "Block", locked: true },
  { id: "type", label: "Type" },
  { id: "club", label: "Club" },
  { id: "planned-volume", label: "Planned volume" },
  { id: "target", label: "Target" },
  { id: "upload-status", label: "Upload status" },
  { id: "evidence", label: "Evidence" },
  { id: "action", label: "Action" },
];

const practiceBlockSuggestedViews: DesktopSavedViewSuggestion[] = [
  {
    title: "Awaiting upload",
    href: "/practice#practice-block-ledger",
    detail: "Keep block, club, target and upload status visible while matching a session.",
  },
  {
    title: "Plan vs actual",
    href: "/practice#practice-block-ledger",
    detail: "Review planned volume, imported evidence and next action after scoring.",
  },
  {
    title: "Coach handoff",
    href: "/practice#practice-block-ledger",
    detail: "Use club, target and evidence columns for coach notes or reports.",
  },
];

function successOutcome(message: string): PracticePlannerOutcome {
  return { message, status: "success" };
}

function errorOutcome(message: string): PracticePlannerOutcome {
  return { message, status: "error" };
}

function practiceDayEvidenceLabel(comparison: PracticeComparison | null, fallbackShotCount = 0) {
  const importedSession = comparison?.importedSession;
  const eligibleShots = comparison?.planVsActual.actualShots ?? fallbackShotCount;
  const uploadCount = importedSession?.sessionCount ?? (eligibleShots > 0 ? 1 : 0);
  const excludedShots = importedSession?.excludedShotCount ?? 0;
  const uploadLabel = `${uploadCount} upload${uploadCount === 1 ? "" : "s"}`;
  const excludedLabel =
    excludedShots > 0
      ? ` ${excludedShots} shot${excludedShots === 1 ? " was" : "s were"} not eligible for scoring and left out.`
      : "";

  return `${eligibleShots} eligible shot${eligibleShots === 1 ? "" : "s"} from ${uploadLabel} on the practice day.${excludedLabel}`;
}

export function PracticePlannerClient({
  goalId,
  context,
  initialPlan,
  savedPlans,
  templates,
  importOptions,
  latestSessionReview,
  initialOptions,
}: PracticePlannerClientProps) {
  const ready = useClientReady();
  const saveContext = usePracticeSaveContext(goalId);
  const operation = useRef(false);
  const [options, setOptions] = useState<GeneratePracticePlanOptions>(() =>
    normalizeInitialOptions(initialOptions),
  );
  const [plan, setPlan] = useState(initialPlan);
  const [drillOptionsByBlock, setDrillOptionsByBlock] = useState<PracticeDrillOptionsByBlock>(() =>
    buildPracticeDrillOptionsByBlock(initialPlan.blocks),
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    () => initialPlan.blocks[0]?.id ?? null,
  );
  const [savedPlanId, setSavedPlanId] = useState<string | null>(initialPlan.id ?? null);
  const [selectedImportId, setSelectedImportId] = useState(
    latestSessionReview?.sourceSessionId ?? importOptions[0]?.id ?? "",
  );
  const [localSavedPlans] = useState(savedPlans);
  const initialSavedPlan = initialPlan.id
    ? (savedPlans.find((savedPlan) => savedPlan.id === initialPlan.id) ?? null)
    : null;
  const [comparison, setComparison] = useState<PracticeComparison | null>(
    initialSavedPlan?.result?.comparison ?? latestSessionReview?.comparison ?? null,
  );
  const [practiceScore, setPracticeScore] = useState<PracticeScore | null>(
    initialSavedPlan?.result
      ? scoreFromSavedPlan(initialSavedPlan)
      : (latestSessionReview?.score ?? null),
  );
  const [outcome, setOutcome] = useState<PracticePlannerOutcome | null>(
    initialSavedPlan?.result
      ? successOutcome(
          practiceDayEvidenceLabel(
            initialSavedPlan.result.comparison,
            initialSavedPlan.result.comparison?.planVsActual.actualShots ?? 0,
          ),
        )
      : latestSessionReview
        ? successOutcome(
            `${practiceDayEvidenceLabel(
              latestSessionReview.comparison,
              latestSessionReview.importedSession.shotCount,
            )} Incomplete planned clubs still pull the score down.`,
          )
        : null,
  );
  const [savedImageDialogOpen, setSavedImageDialogOpen] = useState(false);
  const [savedImagePreviewUrl, setSavedImagePreviewUrl] = useState<string | null>(null);
  const [blockSheetOpen, setBlockSheetOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const sessionSummary = useMemo(
    () => summarizePracticeImportControl(plan, comparison),
    [plan, comparison],
  );
  const focusSummary = useMemo(() => buildPracticeFocusSummary(plan), [plan]);
  const selectedBlock = useMemo(
    () => plan.blocks.find((block) => block.id === selectedBlockId) ?? plan.blocks[0] ?? null,
    [plan.blocks, selectedBlockId],
  );

  function runMutation(work: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    startTransition(async () => {
      try {
        await work();
      } catch {
        setOutcome(
          errorOutcome(
            "The change could not be saved. Your plan and edits remain here; retry when connected.",
          ),
        );
      } finally {
        operation.current = false;
      }
    });
  }

  function updateOptions(patch: Partial<GeneratePracticePlanOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
  }

  function updateFacility(patch: Partial<PracticeFacilityOptions>) {
    setOptions((current) => ({
      ...current,
      facility: { ...current.facility, ...patch },
    }));
  }

  function generatePlanWithOptions(nextOptions: GeneratePracticePlanOptions) {
    setOutcome(null);
    runMutation(async () => {
      try {
        const generated = await generatePracticePlanAction(nextOptions);
        setPlan(generated);
        setOptions(nextOptions);
        setDrillOptionsByBlock(buildPracticeDrillOptionsByBlock(generated.blocks));
        setSelectedBlockId(generated.blocks[0]?.id ?? null);
        setSavedPlanId(null);
        setComparison(null);
        setPracticeScore(null);
      } catch {
        setOutcome(
          errorOutcome(
            "Could not update the plan. Your previous plan and edits are still available. Retry or choose another source session.",
          ),
        );
      }
    });
  }

  function generatePlan() {
    generatePlanWithOptions(options);
  }

  function editSelectedBlock(
    updater: (block: PracticeBlock) => PracticeBlock,
    messageText = "Practice updated. Save the edited plan before upload.",
  ) {
    const blockId = selectedBlock?.id;

    if (!blockId) {
      return;
    }

    setPlan((current) =>
      practicePlanWithEditedBlocks(
        current,
        current.blocks.map((blockItem) =>
          blockItem.id === blockId ? updater(blockItem) : blockItem,
        ),
      ),
    );
    setSavedPlanId(null);
    setComparison(null);
    setPracticeScore(null);
    setOutcome(successOutcome(messageText));
  }

  function moveSelectedBlock(direction: -1 | 1) {
    if (!selectedBlock || isPending) return;
    const index = plan.blocks.findIndex((block) => block.id === selectedBlock.id);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= plan.blocks.length) return;
    const blocks = [...plan.blocks];
    [blocks[index], blocks[destination]] = [blocks[destination], blocks[index]];
    setPlan(practicePlanWithEditedBlocks(plan, blocks));
    setSavedPlanId(null);
    setComparison(null);
    setPracticeScore(null);
    setOutcome(successOutcome("Block order updated. Save this revised plan before starting."));
  }

  function updateSelectedBlockBalls(ballCount: number) {
    const blockId = selectedBlock?.id;

    if (!blockId) {
      return;
    }

    setPlan((current) =>
      practicePlanWithEditedBlocks(
        current,
        updatePracticeBlockBallsWithinTotal(
          current.blocks,
          blockId,
          ballCount,
          current.totalBalls ?? totalBallsForBlocks(current.blocks),
        ),
      ),
    );
    setSavedPlanId(null);
    setComparison(null);
    setPracticeScore(null);
    setOutcome(successOutcome("Practice volume rebalanced. Save the edited plan before upload."));
  }

  function swapSelectedBlockDrill(suggestionId: string) {
    const blockId = selectedBlock?.id;
    const drillOptions = blockId ? (drillOptionsByBlock[blockId] ?? []) : [];

    editSelectedBlock(
      (blockItem) => applyPracticeDrillSuggestion(blockItem, suggestionId, drillOptions),
      "Practice drill swapped. Save the edited plan before upload.",
    );
  }

  function suggestSelectedBlockDrill() {
    if (!selectedBlock) {
      return;
    }

    const suggestion = nextPracticeDrillSuggestion(
      selectedBlock,
      drillOptionsByBlock[selectedBlock.id] ?? [],
    );

    if (!suggestion) {
      return;
    }

    swapSelectedBlockDrill(suggestion.id);
  }

  function openSavedImageDialog(showPngPreview = false) {
    setSavedImagePreviewUrl(showPngPreview ? practicePlanImageDataUrl(plan) : null);
    setSavedImageDialogOpen(true);
  }

  function updateSavedImageDialogOpen(nextOpen: boolean) {
    setSavedImageDialogOpen(nextOpen);

    if (!nextOpen) {
      setSavedImagePreviewUrl(null);
    }
  }

  function savePlan() {
    if (savedPlanId) {
      setOutcome(
        successOutcome("This plan is already saved. Edit a block to create a revised plan."),
      );
      return;
    }
    setOutcome(null);
    runMutation(async () => {
      const result = await savePracticePlanAction(plan, saveContext.forPlan(plan));
      saveContext.saved();
      setSavedPlanId(result.planId);
      setPlan((current) => ({ ...current, id: result.planId, status: "planned" }));
      setComparison(null);
      setPracticeScore(null);
      setOutcome(
        successOutcome(
          "Plan saved. Choose any upload from the practice day to score it with every eligible shot from that day.",
        ),
      );
      openSavedImageDialog(false);
    });
  }

  function linkSelectedSession() {
    if (!selectedImportId) {
      setOutcome(errorOutcome("Choose an uploaded session first."));
      return;
    }

    if (!savedPlanId) {
      setOutcome(errorOutcome("Save this practice plan before importing a session into it."));
      return;
    }

    setOutcome(null);
    runMutation(async () => {
      const result = await linkPracticePlanSessionAction(savedPlanId, selectedImportId);

      if (!result.latestSessionReview) {
        setOutcome(
          errorOutcome(
            result.error ?? "That uploaded session could not be scored against this plan.",
          ),
        );
        return;
      }

      setComparison(result.latestSessionReview.comparison);
      setPracticeScore(result.latestSessionReview.score);
      setPlan((current) => ({
        ...current,
        status: "analysed",
      }));
      setOutcome(
        successOutcome(
          `${practiceDayEvidenceLabel(
            result.latestSessionReview.comparison,
            result.latestSessionReview.importedSession.shotCount,
          )} The combined evidence is now scoring this practice.`,
        ),
      );
    });
  }

  function startPractice() {
    if (!savedPlanId) {
      return;
    }

    setOutcome(null);
    runMutation(async () => {
      await startPracticePlanAction(savedPlanId);
      setPlan((current) => ({ ...current, status: "awaiting_import" }));
      setOutcome(
        successOutcome(
          "Practice started. Upload or sync the matching launch-monitor session when finished.",
        ),
      );
    });
  }

  function saveAndStartPractice() {
    setOutcome(null);
    runMutation(async () => {
      const result = await saveAndStartPracticePlanAction(plan, saveContext.forPlan(plan));
      saveContext.saved();
      setSavedPlanId(result.planId);
      setPlan((current) => ({
        ...current,
        id: result.planId,
        status: result.status,
      }));
      setComparison(null);
      setPracticeScore(null);
      setOutcome(
        successOutcome(
          "Practice started. The matching launch-monitor upload will score each block when the session is finished.",
        ),
      );
    });
  }

  function abandonPlan() {
    if (!savedPlanId) {
      return;
    }

    setOutcome(null);
    runMutation(async () => {
      await abandonPracticePlanAction(savedPlanId);
      setPlan((current) => ({ ...current, status: "abandoned" }));
      setOutcome(successOutcome("Plan abandoned. Generate a new plan when you are ready."));
    });
  }

  function useTemplate(template: PracticeTemplateView) {
    const nextOptions: GeneratePracticePlanOptions = {
      sourceSessionId: options.sourceSessionId,
      focusClub: options.focusClub,
      sessionType: template.sessionType,
      ballCount: template.ballCount,
      timeMinutes: template.timeMinutes,
      energy: options.energy,
      intent: template.intent,
      facility: options.facility,
    };
    generatePlanWithOptions(nextOptions);
  }

  function loadSavedPlan(saved: SavedPracticePlan) {
    const loaded: PracticePlan = {
      ...plan,
      id: saved.id,
      status: saved.status,
      sessionType: saved.sessionType,
      title: saved.title,
      summary: saved.summary,
      totalBalls: saved.totalBalls,
      estimatedTimeMinutes: saved.timeMinutes,
      focusClubs: saved.focusClubs,
      blocks: saved.blocks,
      generation: saved.generation,
      confidenceLabel:
        saved.generation?.prescriptionConfidence ??
        (saved.generation?.sgHandoff || saved.generation?.simulatorHandoff
          ? "Low"
          : plan.confidenceLabel),
      createdAt: saved.plannedAt,
      sourceContext: {
        ...context,
        latestPractice: saved.sourcePractice ?? {
          ...context.latestPractice,
          sessionId: null,
          clubs: [],
        },
      },
    };

    setPlan(loaded);
    setOptions((current) => ({
      ...current,
      sourceSessionId: saved.sourcePractice?.sessionId ?? undefined,
      focusClub: saved.focusClubs[0],
    }));
    setDrillOptionsByBlock(buildPracticeDrillOptionsByBlock(loaded.blocks));
    setSelectedBlockId(loaded.blocks[0]?.id ?? null);
    setSavedPlanId(saved.id);
    setComparison(saved.result?.comparison ?? null);
    setPracticeScore(saved.result ? scoreFromSavedPlan(saved) : null);
  }

  return (
    <div
      id="practice-plan"
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 scroll-mt-28 pb-20"
      data-practice-training-workspace
      data-practice-plan-id={savedPlanId ?? undefined}
    >
      <PracticeTodayCard plan={plan} focusSummary={focusSummary} outcome={outcome} />
      {!practiceScore && !comparison?.sourceSessionId ? (
        <div className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
          <PracticeSequence
            blocks={plan.blocks}
            selectedId={selectedBlock?.id}
            disabled={!ready || isPending}
            onSelect={(index) => setSelectedBlockId(plan.blocks[index].id)}
            onEdit={() => setBlockSheetOpen(true)}
          />
        </div>
      ) : null}
      <PracticeStickyAction
        plan={plan}
        savedPlanId={savedPlanId}
        hasImport={Boolean(comparison?.sourceSessionId || practiceScore)}
        isPending={isPending}
        onSave={savePlan}
        onSaveAndStart={saveAndStartPractice}
        onStart={startPractice}
      />

      <PracticeWorkflow plan={plan} savedPlanId={savedPlanId} comparison={comparison} />
      <PracticeSourceEvidence
        source={plan.sourceContext.latestPractice}
        coachSource={Boolean(plan.generation.coachHandoff)}
        sgSource={plan.generation.sgHandoff}
        simulatorSource={plan.generation.simulatorHandoff}
      />
      {savedPlanId ? (
        <Button asChild variant="outline" className="min-h-11 w-fit">
          <Link href={`/practice?mode=guided&planId=${savedPlanId}`}>Open guided session</Link>
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          Save the plan to open the guided session with these exact blocks.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 border-y border-border/70 py-2.5">
        <PracticeLibrary
          templates={templates}
          savedPlans={localSavedPlans}
          onUseTemplate={useTemplate}
          onLoadSavedPlan={loadSavedPlan}
        />
        <PracticeSessionImportBar
          importOptions={importOptions}
          selectedImportId={selectedImportId}
          onSelect={setSelectedImportId}
          onLink={linkSelectedSession}
          savedPlanId={savedPlanId}
          hasImport={Boolean(comparison?.sourceSessionId || practiceScore)}
          isPending={isPending}
        />
        <PracticeEvidenceLedgerDrawer blocks={plan.blocks} comparison={comparison} />
        {savedPlanId ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => openSavedImageDialog(true)}
          >
            <Eye className="size-4" />
            Range reference
          </Button>
        ) : null}
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(15rem,0.72fr)_minmax(34rem,1.8fr)_minmax(17rem,0.78fr)] xl:items-start 2xl:gap-8">
        <PracticeSetupBar
          options={options}
          updateOptions={updateOptions}
          updateFacility={updateFacility}
          generatePlan={generatePlan}
          isPending={isPending}
          trainingBlocked={
            context.trainingLoad.highRecentLoad ||
            (options.intent === "speed" && context.speed.readinessStatus === "recover")
          }
          trainingGuidance={
            options.intent === "speed"
              ? context.speed.recommendation
              : context.trainingLoad.recommendation
          }
          trainingStatus={
            options.intent === "speed"
              ? `Speed ${context.speed.readinessLabel ?? "BUILD"}`
              : context.trainingLoad.statusLabel
          }
        />

        <PracticeAgenda
          blocks={plan.blocks}
          comparison={comparison}
          score={practiceScore}
          selectedBlockId={selectedBlock?.id ?? null}
          onSelect={setSelectedBlockId}
          onEdit={(blockId) => {
            setSelectedBlockId(blockId);
            setBlockSheetOpen(true);
          }}
        />

        <SessionControlPanel
          context={context}
          plan={plan}
          savedPlanId={savedPlanId}
          summary={sessionSummary}
          score={practiceScore}
          comparison={comparison}
          onSave={savePlan}
          onStart={startPractice}
          onAbandon={abandonPlan}
          onShowPracticeImage={() => openSavedImageDialog(true)}
          isPending={isPending}
        />
      </div>

      <SelectedBlockDetail
        open={blockSheetOpen}
        onOpenChange={setBlockSheetOpen}
        block={selectedBlock}
        comparison={comparison}
        drillOptions={selectedBlock ? (drillOptionsByBlock[selectedBlock.id] ?? []) : []}
        onMove={moveSelectedBlock}
        canMoveEarlier={Boolean(selectedBlock && plan.blocks[0]?.id !== selectedBlock.id)}
        canMoveLater={Boolean(selectedBlock && plan.blocks.at(-1)?.id !== selectedBlock.id)}
        onBallCountChange={updateSelectedBlockBalls}
        onSwapDrill={swapSelectedBlockDrill}
        onSuggestDrill={suggestSelectedBlockDrill}
        isPending={isPending}
      />

      <PracticePlanImageDialog
        open={savedImageDialogOpen}
        onOpenChange={updateSavedImageDialogOpen}
        plan={plan}
        savedPlanId={savedPlanId}
        pngPreviewUrl={savedImagePreviewUrl}
        onPngPreviewChange={setSavedImagePreviewUrl}
      />
    </div>
  );
}

function PracticeWorkflow({
  plan,
  savedPlanId,
  comparison,
}: {
  plan: PracticePlan;
  savedPlanId: string | null;
  comparison: PracticeComparison | null;
}) {
  const hasEvidence = Boolean(comparison?.decisions.some((decision) => decision.actualBalls > 0));
  const hasStarted = Boolean(
    savedPlanId &&
    plan.status &&
    ["awaiting_import", "match_found", "analysed", "active", "completed"].includes(plan.status),
  );
  const steps: OperationStep[] = [
    { id: "brief", label: "Brief", status: "complete" },
    { id: "plan", label: "Plan", status: savedPlanId || hasStarted ? "complete" : "current" },
    {
      id: "start",
      label: "Start",
      status: hasStarted ? "complete" : savedPlanId ? "current" : "upcoming",
    },
    {
      id: "evidence",
      label: "Evidence",
      status: hasEvidence ? "complete" : hasStarted ? "current" : "upcoming",
    },
    { id: "review", label: "Review", status: hasEvidence ? "current" : "upcoming" },
  ];

  return (
    <OperationStepper
      compact
      label="Practice workflow"
      steps={steps}
      className="rounded-lg border-border/70 bg-card/55 shadow-none"
    />
  );
}

function PracticeEvidenceLedgerDrawer({
  blocks,
  comparison,
}: {
  blocks: PracticeBlock[];
  comparison: PracticeComparison | null;
}) {
  const matched = comparison?.decisions.filter((decision) => decision.actualBalls > 0).length ?? 0;

  return (
    <Drawer direction="right">
      <DrawerTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <BookOpen className="size-4" />
          Evidence ledger
          {matched > 0 ? <Badge variant="secondary">{matched}</Badge> : null}
        </Button>
      </DrawerTrigger>
      <DrawerContent className="inset-y-0 right-0 left-auto mt-0 h-full w-full max-w-4xl rounded-none">
        <DrawerHeader className="border-b text-left">
          <DrawerTitle>Plan and measured results</DrawerTitle>
          <DrawerDescription>
            Compare the planned blocks with your uploaded shots.
          </DrawerDescription>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <PracticeBlockLedger blocks={blocks} comparison={comparison} />
        </div>
        <div className="shrink-0 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerClose asChild>
            <Button type="button" variant="outline" className="min-h-11 w-full">
              Close panel
            </Button>
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function PracticeStickyAction({
  plan,
  savedPlanId,
  hasImport,
  isPending,
  onSave,
  onSaveAndStart,
  onStart,
}: {
  plan: PracticePlan;
  savedPlanId: string | null;
  hasImport: boolean;
  isPending: boolean;
  onSave: () => void;
  onSaveAndStart: () => void;
  onStart: () => void;
}) {
  const status = plan.status ?? (savedPlanId ? "planned" : "draft");
  const volume =
    plan.totalBalls === null ? `${plan.estimatedTimeMinutes} min` : `${plan.totalBalls} balls`;

  return (
    <div className="relative z-10 flex min-w-0 items-center justify-between gap-3 rounded-xl border border-primary/25 bg-card p-2.5 shadow-sm lg:sticky lg:top-16">
      <div className="hidden min-w-0 items-center gap-3 px-2 sm:flex">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <Timer className="size-4" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Today&apos;s programme
          </span>
          <span className="block truncate text-sm font-semibold">
            {plan.blocks.length} blocks · {volume}
          </span>
        </span>
      </div>

      <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto [&_button]:min-h-11 [&_button]:max-w-full [&_button]:whitespace-normal">
        {!savedPlanId && status === "draft" ? (
          <Button type="button" variant="ghost" onClick={onSave} disabled={isPending}>
            Save only
          </Button>
        ) : null}
        {hasImport ? (
          <Button asChild className="min-h-11 flex-1 rounded-lg px-5 sm:flex-none">
            <Link href="/today" prefetch={false}>
              Review evidence
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        ) : status === "draft" || !savedPlanId ? (
          <Button
            type="button"
            className="premium-action min-h-11 flex-1 rounded-lg px-5 sm:flex-none"
            onClick={onSaveAndStart}
            disabled={isPending}
          >
            <Save className="size-4" />
            Save &amp; Start Practice
          </Button>
        ) : status === "planned" ? (
          <Button
            type="button"
            className="premium-action min-h-11 flex-1 rounded-lg px-5 sm:flex-none"
            onClick={onStart}
            disabled={isPending}
          >
            <ClipboardCheck className="size-4" />
            Start Practice
          </Button>
        ) : (
          <Button asChild className="premium-action min-h-11 flex-1 rounded-lg px-5 sm:flex-none">
            <Link href="/import" prefetch={false}>
              <Upload className="size-4" />
              Add Practice Evidence
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}

function PracticePlanImageDialog({
  open,
  onOpenChange,
  plan,
  savedPlanId,
  pngPreviewUrl,
  onPngPreviewChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: PracticePlan;
  savedPlanId: string | null;
  pngPreviewUrl: string | null;
  onPngPreviewChange: (url: string | null) => void;
}) {
  const plannedVolume =
    plan.totalBalls === null ? `${plan.estimatedTimeMinutes} min` : `${plan.totalBalls} balls`;
  const focus = plan.focusClubs.map((club) => club.toUpperCase()).join(", ") || "Practice";

  function showPngPreview() {
    onPngPreviewChange(practicePlanImageDataUrl(plan));
  }

  function savePng() {
    const dataUrl = pngPreviewUrl ?? practicePlanImageDataUrl(plan);

    onPngPreviewChange(dataUrl);
    downloadPracticePlanImage(dataUrl, plan, savedPlanId);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      onPngPreviewChange(null);
    }

    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="grid h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[calc(100vw-2rem)]">
        <DialogHeader className="border-b bg-card p-4 text-foreground">
          <DialogTitle>Saved practice reference</DialogTitle>
          <DialogDescription>
            Save this image to your phone so the range blocks are easy to follow.
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 overflow-hidden lg:grid-cols-[minmax(24rem,0.9fr)_minmax(30rem,1.1fr)]">
          <div className="min-h-0 overflow-y-auto bg-muted p-3 lg:bg-background">
            <div className="overflow-hidden rounded-lg border bg-card shadow-inner">
              <div className="rounded-t-lg border-b border-border bg-card p-4 text-foreground lg:border-transparent lg:bg-primary lg:text-primary-foreground">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground lg:text-primary-foreground/75">
                  LM World Tour
                </p>
                <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-2xl font-semibold tracking-normal">{plan.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground lg:text-primary-foreground/85">
                      {plan.summary}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted px-3 py-2 text-right lg:border-primary-foreground/20 lg:bg-card/10">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground lg:text-primary-foreground/75">
                      Reference
                    </p>
                    <p className="text-sm font-semibold">{plannedVolume}</p>
                  </div>
                </div>
              </div>

              <div className="grid gap-2 bg-card p-3 sm:grid-cols-3">
                <MiniMetric label="Planned" value={plannedVolume} />
                <MiniMetric label="Time" value={`${plan.estimatedTimeMinutes} min`} />
                <MiniMetric label="Focus" value={focus} />
              </div>

              <div className="grid gap-2 bg-card px-3 pb-3">
                {plan.blocks.map((block) => (
                  <div key={block.id} className="rounded-lg border bg-primary/5 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">Block {block.order}</Badge>
                          <Badge className={blockTone(block.type)}>
                            {block.type.replace("_", " ")}
                          </Badge>
                        </div>
                        <p className="mt-2 font-semibold">{block.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatClubList(block.clubs)} | {block.ballCount ?? block.timeMinutes}{" "}
                          {block.ballCount === null ? "min" : "balls"}
                        </p>
                      </div>
                      <span className="rounded-md border bg-background px-2 py-1 text-xs font-semibold">
                        Target: {shortTarget(block.successTarget)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-5">{block.drill}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="min-h-0 overflow-y-auto border-t bg-muted p-3 lg:border-l lg:border-t-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">PNG preview</p>
              <Badge variant="outline">{pngPreviewUrl ? "Generated" : "Not generated"}</Badge>
            </div>

            {pngPreviewUrl ? (
              <div className="mt-3 overflow-auto rounded-lg border bg-card p-2">
                <Image
                  src={pngPreviewUrl}
                  alt="Saved practice reference PNG preview"
                  width={1200}
                  height={practicePlanImageHeight(plan)}
                  unoptimized
                  className="h-auto w-full rounded-md"
                />
              </div>
            ) : (
              <div className="mt-3 grid min-h-80 place-items-center rounded-lg border border-dashed bg-card p-6 text-center">
                <div className="max-w-sm">
                  <Eye className="mx-auto size-8 text-primary" />
                  <p className="mt-3 text-sm font-semibold">Generate the practice PNG</p>
                  <p className="mt-1 text-sm leading-5 text-muted-foreground">
                    The image version appears here, ready to save or screenshot before practice.
                  </p>
                  <Button type="button" className="mt-4 rounded-lg" onClick={showPngPreview}>
                    <Eye className="size-4" />
                    Show PNG
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t bg-card p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" variant="outline" className="rounded-lg" onClick={showPngPreview}>
            <Eye className="size-4" />
            Show PNG
          </Button>
          <Button type="button" className="rounded-lg" onClick={savePng}>
            <Download className="size-4" />
            Save as image
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PracticeBlockLedger({
  blocks,
  comparison,
}: {
  blocks: PracticeBlock[];
  comparison: PracticeComparison | null;
}) {
  const rows = blocks.map((block) => {
    const row = compactPracticeBlockRow(block, comparison);
    const decision = comparison?.decisions.find((item) => item.blockId === block.id) ?? null;

    return { block, row, decision };
  });
  const resultLabel = `${rows.length} blocks`;

  return (
    <Card
      id="practice-block-ledger"
      data-workbench-scope="practice-blocks"
      className="scroll-mt-28 p-3 shadow-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold tracking-normal">Practice block ledger</h3>
          <p className="mt-1 max-w-3xl text-sm leading-5 text-muted-foreground">
            Exportable plan-vs-upload evidence for every drill block before the practice becomes a
            coach note or report.
          </p>
        </div>
        <Badge variant="outline" className="w-fit">
          {resultLabel}
        </Badge>
      </div>

      <DesktopTableWorkbenchControls
        viewKey="practice-blocks"
        scope="practice-blocks"
        currentViewLabel="Practice block ledger"
        resultLabel={resultLabel}
        columns={practiceBlockColumns}
        suggestedViews={practiceBlockSuggestedViews}
        exportTableId="practice-blocks"
        exportFileName="forekinghell-practice-block-ledger.csv"
        className="my-3"
      />

      <DataTableFrame mainTable mainTableLabel="Practice block ledger table" stickyFirstColumn>
        <Table
          data-workbench-export-table="practice-blocks"
          aria-describedby="practice-block-ledger-summary"
        >
          <TableCaption id="practice-block-ledger-summary" className="sr-only">
            Practice block ledger showing block, type, club, planned volume, target, upload status,
            imported evidence and recommended action.
          </TableCaption>
          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-card">
            <TableRow>
              <TableHead
                data-column="block"
                className="sticky left-0 z-20 min-w-56 bg-card shadow-[1px_0_0_hsl(var(--border))]"
              >
                Block
              </TableHead>
              <TableHead data-column="type">Type</TableHead>
              <TableHead data-column="club">Club</TableHead>
              <TableHead data-column="planned-volume">Planned volume</TableHead>
              <TableHead data-column="target">Target</TableHead>
              <TableHead data-column="upload-status">Upload status</TableHead>
              <TableHead data-column="evidence">Evidence</TableHead>
              <TableHead data-column="action" className="text-right">
                Action
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length > 0 ? (
              rows.map(({ block, row, decision }) => (
                <TableRow key={block.id} tabIndex={0} className="focus-aaa outline-none">
                  <TableCell
                    data-column="block"
                    className="sticky left-0 z-10 min-w-56 bg-card font-medium shadow-[1px_0_0_hsl(var(--border))]"
                  >
                    <span className="block max-w-64 truncate">{row.blockLabel}</span>
                    <span className="mt-1 block max-w-64 truncate text-xs text-muted-foreground">
                      {row.title}
                    </span>
                  </TableCell>
                  <TableCell data-column="type" className="capitalize">
                    {row.typeLabel}
                  </TableCell>
                  <TableCell data-column="club">{row.clubLabel || "Mixed"}</TableCell>
                  <TableCell data-column="planned-volume">{row.volumeLabel}</TableCell>
                  <TableCell data-column="target" className="min-w-64">
                    {row.successTarget}
                  </TableCell>
                  <TableCell data-column="upload-status">
                    <Badge variant="outline" className={importStatusTone(row.importStatus)}>
                      {row.statusLabel}
                    </Badge>
                  </TableCell>
                  <TableCell data-column="evidence" className="min-w-56">
                    {row.importedEvidence}
                  </TableCell>
                  <TableCell data-column="action" className="min-w-44 text-right">
                    {row.importStatus === "not_scored"
                      ? "Complete manually"
                      : practiceDecisionAction(decision)}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={practiceBlockColumns.length} className="h-24 text-center">
                  Generate a plan to create the practice ledger.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DataTableFrame>
    </Card>
  );
}

function normalizeInitialOptions(
  options: GeneratePracticePlanOptions,
): GeneratePracticePlanOptions {
  return {
    sourceSessionId: options.sourceSessionId,
    focusClub: options.focusClub,
    sessionType: options.sessionType,
    ballCount: options.ballCount ?? 80,
    timeMinutes: options.timeMinutes,
    energy: options.energy,
    intent: options.intent,
    facility: {
      chippingGreen: true,
      bunker: true,
      puttingGreen: true,
      distanceAvailableFt: 30,
      speedSticks: false,
      golfClubOnly: true,
      rapsodoSpeed: true,
      overrideTrainingLoad: false,
      ...options.facility,
    },
  };
}

function PracticeSetupBar({
  options,
  updateOptions,
  updateFacility,
  generatePlan,
  isPending,
  trainingBlocked,
  trainingGuidance,
  trainingStatus,
}: {
  options: GeneratePracticePlanOptions;
  updateOptions: (patch: Partial<GeneratePracticePlanOptions>) => void;
  updateFacility: (patch: Partial<PracticeFacilityOptions>) => void;
  generatePlan: () => void;
  isPending: boolean;
  trainingBlocked: boolean;
  trainingGuidance: string;
  trainingStatus: string;
}) {
  const showBalls = ["range", "course_warmup", "mixed"].includes(options.sessionType);
  const selectedBallCount = options.facility?.customBalls
    ? "custom"
    : String(options.ballCount ?? 80);
  const facilities = [
    { value: "golfClubOnly", label: "Range" },
    { value: "chippingGreen", label: "Short game" },
    { value: "puttingGreen", label: "Putting" },
    { value: "bunker", label: "Bunker" },
  ] as const;
  const selectedFacilities = facilities
    .filter((facility) => Boolean(options.facility?.[facility.value]))
    .map((facility) => facility.value);

  return (
    <aside className="min-w-0 xl:sticky xl:top-4" data-practice-session-brief>
      <div className="border-b border-border/70 pb-3">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Session brief
        </p>
        <h2 className="mt-1 font-heading text-xl font-semibold">Set the conditions</h2>
        <p className="mt-1 text-sm leading-5 text-muted-foreground">
          Give the coach enough context to shape today, then rebuild the programme.
        </p>
      </div>

      <div className="grid gap-4 py-4">
        <CompactSelect
          label="Session"
          value={options.sessionType}
          options={sessionTypes}
          onChange={(value) => updateOptions({ sessionType: value as PracticeSessionType })}
        />
        {showBalls ? (
          <CompactSelect
            label="Balls"
            value={selectedBallCount}
            options={[
              ...ballCounts.map((count) => ({ value: String(count), label: `${count}` })),
              { value: "custom", label: "Custom" },
            ]}
            onChange={(value) => {
              if (value === "custom") {
                updateFacility({ customBalls: options.ballCount ?? 80 });
              } else {
                updateFacility({ customBalls: null });
                updateOptions({ ballCount: Number(value) });
              }
            }}
          />
        ) : null}
        <CompactSelect
          label="Time"
          value={String(options.timeMinutes)}
          options={timeOptions.map((minutes) => ({
            value: String(minutes),
            label: `${minutes} min`,
          }))}
          onChange={(value) => updateOptions({ timeMinutes: Number(value) })}
        />
        <CompactSelect
          label="Energy"
          value={options.energy}
          options={energyOptions}
          onChange={(value) => updateOptions({ energy: value as PracticeEnergyLevel })}
        />
        <CompactSelect
          label="Intent"
          value={options.intent}
          options={intentOptions}
          onChange={(value) => updateOptions({ intent: value as PracticeIntent })}
        />
      </div>

      <div className="border-t border-border/70 py-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Facilities
        </p>
        <ToggleGroup
          type="multiple"
          value={selectedFacilities}
          onValueChange={(values) => {
            facilities.forEach((facility) => {
              updateFacility({ [facility.value]: values.includes(facility.value) });
            });
          }}
          variant="outline"
          className="flex w-full flex-wrap justify-start gap-1.5"
          aria-label="Available practice facilities"
        >
          {facilities.map((facility) => (
            <ToggleGroupItem
              key={facility.value}
              value={facility.value}
              className="min-h-9 rounded-lg px-2.5 text-xs"
            >
              {facility.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {options.sessionType === "speed" && trainingBlocked ? (
          <label className="mt-3 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Checkbox
              checked={Boolean(options.facility?.overrideTrainingLoad)}
              onCheckedChange={(checked) =>
                updateFacility({ overrideTrainingLoad: checked === true })
              }
            />
            Override training-load block
          </label>
        ) : null}
      </div>

      <div
        className={cn(
          "border-y border-border/70 py-4",
          trainingBlocked && "border-[var(--status-warning-border)]",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Current training load
          </p>
          <Badge variant={trainingBlocked ? "destructive" : "secondary"}>{trainingStatus}</Badge>
        </div>
        <p className="mt-2 text-sm leading-5 text-foreground">{trainingGuidance}</p>
      </div>

      <Button
        className="mt-4 min-h-11 w-full rounded-lg"
        onClick={generatePlan}
        disabled={isPending}
      >
        <WandSparkles className="size-4" />
        Rebuild today&apos;s plan
      </Button>
    </aside>
  );
}

function PracticeSessionImportBar({
  importOptions,
  selectedImportId,
  onSelect,
  onLink,
  savedPlanId,
  hasImport,
  isPending,
}: {
  importOptions: PracticeImportOption[];
  selectedImportId: string;
  onSelect: (sessionId: string) => void;
  onLink: () => void;
  savedPlanId: string | null;
  hasImport: boolean;
  isPending: boolean;
}) {
  const selectedSession = importOptions.find((option) => option.id === selectedImportId) ?? null;

  return (
    <Drawer direction="right">
      <DrawerTrigger asChild>
        <Button type="button" variant="ghost" size="sm" data-practice-import-trigger>
          <Upload className="size-4" />
          {hasImport ? "Change evidence" : "Import evidence"}
        </Button>
      </DrawerTrigger>
      <DrawerContent className="inset-y-0 right-0 left-auto mt-0 h-full w-full max-w-xl rounded-none">
        <DrawerHeader className="border-b text-left">
          <DrawerTitle>Match the practice day</DrawerTitle>
          <DrawerDescription>
            Choose any upload from the practice day. The result combines every eligible
            launch-monitor shot from that day, including range and simulated-course sessions.
          </DrawerDescription>
        </DrawerHeader>
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4">
          {importOptions.length > 0 ? (
            <>
              <label className="grid min-w-0 gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Practice-day anchor
                <Select value={selectedImportId} onValueChange={onSelect}>
                  <SelectTrigger className="min-h-11 w-full min-w-0 max-w-full normal-case tracking-normal">
                    <SelectValue placeholder="Choose uploaded session" />
                  </SelectTrigger>
                  <SelectContent>
                    {importOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.dateLabel} | {option.shotCount} shots |{" "}
                        {formatSessionOptionType(option.sessionType)} | {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <div className="border-y border-border/70 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Selected day
                </p>
                <p className="mt-2 text-lg font-semibold">
                  {selectedSession ? selectedSession.dateLabel : "No session selected"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedSession
                    ? "All eligible launch-monitor uploads from this day will be combined."
                    : "Upload a launch-monitor session first."}
                </p>
              </div>
              <Button
                className="min-h-11 rounded-lg"
                onClick={onLink}
                disabled={isPending || !selectedImportId || !savedPlanId}
              >
                <Upload className="size-4" />
                {savedPlanId
                  ? hasImport
                    ? "Use this day's evidence"
                    : "Score this practice day"
                  : "Save plan first"}
              </Button>
            </>
          ) : (
            <AppEmptyState
              icon={<Upload className="size-5" />}
              title="No uploaded sessions yet"
              description="Import the matching launch-monitor session before scoring this plan."
              primaryAction={
                <Button asChild size="sm">
                  <Link href="/import" prefetch={false}>
                    <Upload className="size-4" />
                    Import data
                  </Link>
                </Button>
              }
            />
          )}
        </div>
        <div className="shrink-0 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerClose asChild>
            <Button type="button" variant="outline" className="min-h-11 w-full">
              Close panel
            </Button>
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function PracticeTodayCard({
  plan,
  focusSummary,
  outcome,
}: {
  plan: PracticePlan;
  focusSummary: ReturnType<typeof buildPracticeFocusSummary>;
  outcome: PracticePlannerOutcome | null;
}) {
  const plannedBalls = plan.totalBalls === null ? "Timed" : `${plan.totalBalls} balls`;

  return (
    <header className="grid min-w-0 gap-3" data-practice-answer-card>
      <PageHeader
        title="Practice Planner"
        description={`${plan.title} · ${focusSummary.main}`}
        metrics={[
          { label: "Plan state", value: (plan.status ?? "draft").replaceAll("_", " ") },
          { label: "Blocks", value: String(plan.blocks.length) },
          { label: "Volume", value: plannedBalls },
          { label: "Duration", value: `${plan.estimatedTimeMinutes} min` },
        ]}
      />

      {outcome ? (
        <Alert
          variant={outcome.status === "error" ? "destructive" : "default"}
          role={outcome.status === "error" ? "alert" : "status"}
          aria-live={outcome.status === "error" ? "assertive" : "polite"}
          className={cn(
            outcome.status === "success" &&
              "border-[var(--status-success-border)] bg-[var(--status-success-surface)] text-[var(--status-success-foreground)] [&_[data-slot=alert-description]]:text-[var(--status-success-foreground)]",
          )}
          data-practice-outcome={outcome.status}
        >
          {outcome.status === "error" ? (
            <AlertCircle className="size-4" aria-hidden />
          ) : (
            <CheckCircle2 className="size-4" aria-hidden />
          )}
          <AlertDescription className="font-medium">{outcome.message}</AlertDescription>
        </Alert>
      ) : null}
    </header>
  );
}

function formatSessionOptionType(sessionType: string) {
  return sessionType
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function PracticeAgenda({
  blocks,
  comparison,
  score,
  selectedBlockId,
  onSelect,
  onEdit,
}: {
  blocks: PracticeBlock[];
  comparison: PracticeComparison | null;
  score: PracticeScore | null;
  selectedBlockId: string | null;
  onSelect: (blockId: string) => void;
  onEdit: (blockId: string) => void;
}) {
  const totalBalls = blocks.reduce((total, block) => total + (block.ballCount ?? 0), 0);
  const hasEvidence = Boolean(comparison?.decisions.some((decision) => decision.actualBalls > 0));
  const programmeBlocks = primaryProgrammeBlocks(blocks);
  const programmeBlockIds = new Set(programmeBlocks.map((block) => block.id));
  const supportingBlocks = blocks.filter((block) => !programmeBlockIds.has(block.id));

  return (
    <section className="min-w-0" data-practice-agenda>
      <div className="mb-4 flex items-end justify-between gap-3 border-b border-border/70 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            {hasEvidence ? "Measured review" : "Today's practice plan"}
          </p>
          <h2 className="mt-1 font-heading text-2xl font-semibold tracking-tight">
            {hasEvidence ? "Plan versus actual" : "Your training programme"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {hasEvidence
              ? "Targets are shown beside the imported values that scored them."
              : `${programmeBlocks.length} connected blocks${supportingBlocks.length ? ` · ${supportingBlocks.length} supporting` : ""} · ${totalBalls} planned balls`}
          </p>
        </div>
        <Badge variant={hasEvidence ? "secondary" : "outline"}>
          {hasEvidence ? `${score?.score ?? "—"}/100` : "Scored after upload"}
        </Badge>
      </div>

      {hasEvidence ? (
        <PlanVsActual comparison={comparison} blocks={blocks} score={score} />
      ) : (
        <div className="grid gap-3">
          <ol className="relative grid gap-3 before:absolute before:top-8 before:bottom-8 before:left-[1.45rem] before:w-px before:bg-gradient-to-b before:from-primary before:via-primary/45 before:to-border motion-reduce:before:bg-border">
            {programmeBlocks.map((block) => {
              const row = compactPracticeBlockRow(block, comparison);
              const selected = block.id === selectedBlockId;

              return (
                <li key={block.id} className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-3">
                  <button
                    type="button"
                    className={cn(
                      "relative z-10 mt-5 grid size-12 place-items-center rounded-full border bg-card font-heading text-lg font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected && "border-primary bg-primary text-primary-foreground",
                    )}
                    onClick={() => onSelect(block.id)}
                    aria-label={`Select block ${block.order}: ${block.title}`}
                    aria-pressed={selected}
                  >
                    {String(block.order).padStart(2, "0")}
                  </button>

                  <Card
                    className={cn(
                      "relative gap-0 overflow-visible py-0 shadow-sm transition-[box-shadow] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none",
                      selected && "ring-primary/35 shadow-lg",
                    )}
                    data-practice-programme-block
                  >
                    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_11rem]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className={blockTone(block.type)}>
                            {row.clubLabel || "Mixed clubs"}
                          </Badge>
                          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            {row.typeLabel}
                          </span>
                        </div>
                        <h3 className="mt-2 font-heading text-xl font-semibold tracking-tight">
                          {block.title}
                        </h3>
                        <p className="mt-2 text-sm leading-6 text-foreground">{block.drill}</p>
                      </div>

                      <div className="grid content-start gap-3 border-l border-border/70 pl-4">
                        <ProgrammeFact label="Volume" value={row.volumeLabel} />
                        <ProgrammeFact label="Success target" value={block.successTarget} />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-muted/25 px-4 py-3">
                      <p className="min-w-0 flex-1 text-xs leading-5 text-muted-foreground">
                        <span className="font-semibold text-foreground">Why this block: </span>
                        {block.purpose}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(block.id)}
                        className="shrink-0"
                      >
                        Edit block
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ol>
          {supportingBlocks.length > 0 ? (
            <SupportingBlocksDrawer blocks={supportingBlocks} onEdit={onEdit} />
          ) : null}
        </div>
      )}
    </section>
  );
}

function primaryProgrammeBlocks(blocks: PracticeBlock[]) {
  if (blocks.length <= 5) return blocks;

  const supportBlock =
    blocks.find((block) => block.type === "baseline") ??
    blocks.find((block) => block.type === "warmup" || block.type === "warmup_round") ??
    blocks[blocks.length - 1];

  return blocks.filter((block) => block.id !== supportBlock?.id).slice(0, 5);
}

function SupportingBlocksDrawer({
  blocks,
  onEdit,
}: {
  blocks: PracticeBlock[];
  onEdit: (blockId: string) => void;
}) {
  return (
    <Drawer direction="right">
      <DrawerTrigger asChild>
        <Button type="button" variant="outline" className="ml-12 min-h-11 justify-between">
          {blocks.length} supporting {blocks.length === 1 ? "block" : "blocks"} kept in the plan
          <ChevronRight className="size-4" />
        </Button>
      </DrawerTrigger>
      <DrawerContent className="inset-y-0 right-0 left-auto mt-0 h-full w-full max-w-xl rounded-none">
        <DrawerHeader className="border-b text-left">
          <DrawerTitle>Supporting practice blocks</DrawerTitle>
          <DrawerDescription>
            These remain in the saved programme and its calculations, outside the five-block visual
            focus.
          </DrawerDescription>
        </DrawerHeader>
        <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-4">
          {blocks.map((block) => (
            <Card key={block.id} className="gap-0 py-0">
              <div className="p-4">
                <Badge variant="outline">Block {block.order}</Badge>
                <h3 className="mt-2 font-heading text-lg font-semibold">{block.title}</h3>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">{block.drill}</p>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border/70 px-4 py-3">
                <span className="text-xs font-semibold">
                  {block.ballCount ?? block.timeMinutes}{" "}
                  {block.ballCount === null ? "min" : "balls"}
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(block.id)}>
                  Edit block <ChevronRight className="size-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
        <div className="shrink-0 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerClose asChild>
            <Button type="button" variant="outline" className="min-h-11 w-full">
              Close panel
            </Button>
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function ProgrammeFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold leading-5 text-foreground">{value}</p>
    </div>
  );
}

function SelectedBlockDetail({
  open,
  onOpenChange,
  block,
  comparison,
  drillOptions,
  onMove,
  canMoveEarlier,
  canMoveLater,
  onBallCountChange,
  onSwapDrill,
  onSuggestDrill,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  block: PracticeBlock | null;
  comparison: PracticeComparison | null;
  drillOptions: PracticeDrillSuggestion[];
  onMove: (direction: -1 | 1) => void;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  onBallCountChange: (ballCount: number) => void;
  onSwapDrill: (suggestionId: string) => void;
  onSuggestDrill: () => void;
  isPending: boolean;
}) {
  if (!block) {
    return null;
  }

  const row = compactPracticeBlockRow(block, comparison);
  const decision = comparison?.decisions.find((item) => item.blockId === block.id) ?? null;
  const options = drillOptions.length > 0 ? drillOptions : buildPracticeDrillOptions(block);

  return (
    <div data-selected-practice-block>
      <ResponsiveDetailPanel
        open={open}
        onOpenChange={onOpenChange}
        title={block.title}
        description={`${row.blockLabel} · ${row.clubLabel || "Mixed"} · ${row.volumeLabel}`}
        contentClassName="grid gap-3"
      >
        <div className="grid gap-3" data-selected-block-sheet-content>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{row.blockLabel}</Badge>
                <Badge className={blockTone(block.type)}>{row.typeLabel}</Badge>
                <Badge variant="outline" className={importStatusTone(row.importStatus)}>
                  {row.statusLabel}
                </Badge>
              </div>
              <h3 className="mt-2 text-2xl font-semibold tracking-normal">{block.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {row.clubLabel || "Mixed"} · {row.volumeLabel}
              </p>
            </div>
            <MiniMetric label="Target" value={shortTarget(block.successTarget)} />
          </div>

          <div className="grid gap-2">
            <DetailLine label="Why" value={block.purpose} />
            <DetailLine label="How to practise" value={block.drill} />
            <DetailLine label="Success" value={block.successTarget} />
            <DetailLine label="Record" value={block.recordPrompt} />
            <DetailLine label="Scored from" value={scoredFromLabel(block)} />
          </div>

          <div className="flex flex-wrap gap-2" aria-label="Block order">
            <Button
              type="button"
              variant="outline"
              disabled={isPending || !canMoveEarlier}
              onClick={() => onMove(-1)}
            >
              Move block earlier
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isPending || !canMoveLater}
              onClick={() => onMove(1)}
            >
              Move block later
            </Button>
          </div>
          <PracticeBlockEditControls
            block={block}
            options={options}
            onBallCountChange={onBallCountChange}
            onSwapDrill={onSwapDrill}
            onSuggestDrill={onSuggestDrill}
            disabled={isPending}
          />

          {row.importStatus !== "not_scored" ? (
            <div className="rounded-lg border border-dashed bg-muted/20 p-3 text-sm leading-5 text-muted-foreground">
              {decision ? (
                <>
                  <p className="font-semibold text-foreground">
                    Uploaded result: {decision.result.replace("_", " ")}
                  </p>
                  <p className="mt-1 font-medium text-foreground">{row.resultNote}</p>
                  <p className="mt-1">Actual: {decision.actual}</p>
                  <p>{decision.summary}</p>
                </>
              ) : (
                "Upload the matching Rapsodo session and LM World Tour will score this block from the shot data."
              )}
            </div>
          ) : null}
        </div>
      </ResponsiveDetailPanel>
    </div>
  );
}

function PracticeBlockEditControls({
  block,
  options,
  onBallCountChange,
  onSwapDrill,
  onSuggestDrill,
  disabled,
}: {
  block: PracticeBlock;
  options: PracticeDrillSuggestion[];
  onBallCountChange: (ballCount: number) => void;
  onSwapDrill: (suggestionId: string) => void;
  onSuggestDrill: () => void;
  disabled: boolean;
}) {
  const currentBalls = block.ballCount ?? Math.max(1, Math.round(block.timeMinutes * 1.5));
  const currentOptionId = selectedPracticeDrillOptionId(block, options);
  const nextSuggestion = nextPracticeDrillSuggestion(block, options);

  return (
    <div className="mt-3 rounded-lg border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Tune block</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onSuggestDrill}
          disabled={disabled || !nextSuggestion}
          className="rounded-lg"
        >
          <RefreshCw className="size-3.5" />
          Suggest drill
        </Button>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_13rem]">
        <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Swap drill
          <Select
            value={currentOptionId}
            onValueChange={(value) => {
              if (value) {
                onSwapDrill(value);
              }
            }}
            disabled={disabled}
          >
            <SelectTrigger className="h-9 min-w-0 normal-case tracking-normal">
              <SelectValue placeholder="Current custom drill" />
            </SelectTrigger>
            <SelectContent>
              {options.map((suggestion) => (
                <SelectItem key={suggestion.id} value={suggestion.id}>
                  {suggestion.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <div className="grid gap-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Balls
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Decrease block balls"
              onClick={() => onBallCountChange(currentBalls - 1)}
              disabled={disabled || currentBalls <= 1}
            >
              <Minus className="size-3.5" />
            </Button>
            <Input
              type="number"
              aria-label="Balls in this practice block"
              min={1}
              max={200}
              inputMode="numeric"
              className="h-9 min-w-0 text-center"
              value={currentBalls}
              onChange={(event) => onBallCountChange(Number(event.target.value))}
              disabled={disabled}
            />
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Increase block balls"
              onClick={() => onBallCountChange(currentBalls + 1)}
              disabled={disabled || currentBalls >= 200}
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SessionControlPanel({
  context,
  plan,
  savedPlanId,
  summary,
  score,
  comparison,
  onSave,
  onStart,
  onAbandon,
  onShowPracticeImage,
  isPending,
}: {
  context: PracticePlannerContext;
  plan: PracticePlan;
  savedPlanId: string | null;
  summary: ReturnType<typeof summarizePracticeImportControl>;
  score: PracticeScore | null;
  comparison: PracticeComparison | null;
  onSave: () => void;
  onStart: () => void;
  onAbandon: () => void;
  onShowPracticeImage: () => void;
  isPending: boolean;
}) {
  const hasImport = Boolean(score || comparison?.sourceSessionId);
  const status = plan.status ?? (savedPlanId ? "planned" : "draft");
  const evidenceConfidence = comparison?.matchConfidence
    ? `${comparison.matchConfidence}% match`
    : `${plan.confidenceLabel} plan confidence`;
  const latestWeakness =
    context.latestPractice.biggestOpportunity ?? context.latestPractice.scoringIssue;
  const currentGoal =
    context.progress.priorities[0]?.title ??
    context.progress.weakestSignal ??
    "Build a trusted baseline";
  const previousSession = score
    ? `${score.verdict} · ${score.score}/100`
    : `${context.latestPractice.dateLabel} · ${context.latestPractice.scoringIssue}`;

  return (
    <aside className="min-w-0 xl:sticky xl:top-4 xl:self-start" data-practice-context>
      <div className="border-b border-border/70 pb-3">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Context</p>
        <h2 className="mt-1 font-heading text-xl font-semibold">Why today looks like this</h2>
      </div>

      <div className="divide-y divide-border/70">
        <ContextItem label="Why this plan" value={plan.why.slice(0, 2).join(" ") || plan.summary} />
        <ContextItem
          label="Evidence confidence"
          value={evidenceConfidence}
          detail={
            hasImport
              ? `${summary.matchedBlocks}/${summary.totalBlocks} blocks matched`
              : plan.generation.label
          }
        />
        <ContextItem label="Latest weakness" value={latestWeakness} />
        <ContextItem
          label="Current goal"
          value={currentGoal}
          detail={context.progress.priorities[0]?.reason}
        />
        <ContextItem label="Previous session result" value={previousSession} />
      </div>

      <div className="mt-4 border-l-2 border-primary bg-primary/5 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
        Manual notes can add context. Only imported launch-monitor rows can pass, partially pass, or
        fail a block.
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {savedPlanId ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onShowPracticeImage}
            disabled={isPending}
          >
            <Eye className="size-4" /> Range reference
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={onSave} disabled={isPending}>
            <Save className="size-4" /> Save draft
          </Button>
        )}
        {status === "planned" && !hasImport ? (
          <Button type="button" variant="ghost" size="sm" onClick={onStart} disabled={isPending}>
            Start now
          </Button>
        ) : null}
        {(status === "planned" || status === "awaiting_import" || status === "match_found") &&
        !hasImport ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" disabled={isPending}>
                Abandon
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Abandon this practice plan?</AlertDialogTitle>
                <AlertDialogDescription>
                  The plan remains in history, but it will stop waiting for uploaded evidence.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep plan</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={onAbandon}>
                  Mark abandoned
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
    </aside>
  );
}

function ContextItem({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="py-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 text-sm font-semibold leading-5 text-foreground">{value}</p>
      {detail ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

function PlanVsActual({
  comparison,
  blocks,
  score,
}: {
  comparison: PracticeComparison | null;
  blocks: PracticeBlock[];
  score: PracticeScore | null;
}) {
  if (!comparison?.decisions.length) {
    return (
      <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        Upload the matching launch-monitor session to see whether the practice worked.
      </div>
    );
  }

  const scoredBlockIds = practiceScoredBlockIds(blocks);
  const scoredDecisions = comparison.decisions.filter((decision) =>
    scoredBlockIds.has(decision.blockId),
  );
  const mostImportant =
    scoredDecisions.find((decision) => decision.decision === "keep_priority") ??
    scoredDecisions.find((decision) => decision.result === "failed") ??
    scoredDecisions.find((decision) => decision.result === "mixed") ??
    scoredDecisions[0];
  const outcome = summarizePracticeOutcome(comparison, score?.score ?? null, scoredBlockIds);
  const OutcomeIcon = outcome.status === "passed" ? CheckCircle2 : AlertCircle;

  return (
    <div className="grid gap-3" data-plan-vs-actual>
      <div
        data-practice-result={outcome.status}
        role="status"
        aria-label={`Practice result: ${outcome.label}. Score ${score?.score ?? 0} out of 100. ${outcome.detail}`}
        className={cn(
          "grid gap-4 rounded-xl border-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center",
          outcome.status === "passed" &&
            "border-[var(--status-success-border)] bg-[var(--status-success-surface)] text-[var(--status-success-foreground)]",
          outcome.status === "not_passed" &&
            "border-[var(--status-warning-border)] bg-[var(--status-warning-surface)] text-[var(--status-warning-foreground)]",
          outcome.status === "awaiting_evidence" && "border-border bg-muted text-foreground",
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-current/20 bg-background/65">
            <OutcomeIcon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] opacity-80">
              Practice result
            </p>
            <h3 className="mt-1 font-heading text-2xl font-semibold tracking-tight">
              {outcome.label}
            </h3>
            <p className="mt-1 text-sm font-medium leading-5">{outcome.detail}</p>
          </div>
        </div>
        <div className="rounded-lg border border-current/20 bg-background/65 px-4 py-3 text-center">
          <p className="font-heading text-3xl font-semibold tabular-nums">
            {score?.score ?? 0}/100
          </p>
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.13em] opacity-75">
            Overall score
          </p>
        </div>
      </div>

      {scoredDecisions.map((decision, index) => {
        const block = blocks.find((item) => item.id === decision.blockId) ?? null;
        const mattersMost = decision.blockId === mostImportant?.blockId;
        const ResultIcon =
          decision.result === "passed"
            ? CheckCircle2
            : decision.result === "failed"
              ? AlertCircle
              : Minus;

        return (
          <Card
            key={decision.blockId}
            className={cn(
              "gap-0 border-l-4 py-0 shadow-sm",
              practiceComparisonCardTone(decision.result),
              mattersMost && "ring-primary/45 shadow-lg",
            )}
            data-practice-measured-block
          >
            <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-full bg-muted font-heading text-sm font-semibold">
                    {String(block?.order ?? index + 1).padStart(2, "0")}
                  </span>
                  <Badge
                    variant="outline"
                    className={practiceComparisonResultTone(decision.result)}
                  >
                    <ResultIcon className="size-3.5" aria-hidden />
                    {practiceDecisionResultLabel(decision)}
                  </Badge>
                  {mattersMost ? <Badge>Block that mattered most</Badge> : null}
                </div>
                <h3 className="mt-3 font-heading text-xl font-semibold tracking-tight">
                  {decision.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {block?.clubs.map((club) => club.toUpperCase()).join(", ") || "Mixed clubs"} ·{" "}
                  {decision.actualBalls}/{decision.plannedBalls ?? "timed"} measured
                </p>
              </div>

              <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:w-[25rem]">
                <div className="border-l-2 border-border pl-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Planned target
                  </p>
                  <p className="mt-1 text-sm font-semibold leading-5">{decision.target}</p>
                </div>
                <div className="border-l-2 border-primary pl-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Measured actual
                  </p>
                  <p className="mt-1 text-sm font-semibold leading-5">{decision.actual}</p>
                </div>
              </div>
            </div>
            <div className="border-t border-border/70 bg-muted/25 px-4 py-3 text-xs leading-5 text-muted-foreground">
              {decision.summary}
            </div>
          </Card>
        );
      })}

      <div className="mt-2 border-y border-primary/30 bg-primary/5 px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary">
          Next Practice
        </p>
        <p className="mt-2 font-heading text-lg font-semibold leading-6">
          {comparison.nextRecommendation}
        </p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Recommendation derived from the matched shot rows in this review.
        </p>
      </div>
    </div>
  );
}

function PracticeLibrary({
  templates,
  savedPlans,
  onUseTemplate,
  onLoadSavedPlan,
}: {
  templates: PracticeTemplateView[];
  savedPlans: SavedPracticePlan[];
  onUseTemplate: (template: PracticeTemplateView) => void;
  onLoadSavedPlan: (plan: SavedPracticePlan) => void;
}) {
  return (
    <Drawer direction="right">
      <DrawerTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <SlidersHorizontal className="size-4" />
          Templates &amp; saved plans
          <Badge variant="secondary">{templates.length + savedPlans.length}</Badge>
        </Button>
      </DrawerTrigger>
      <DrawerContent className="inset-y-0 right-0 left-auto mt-0 h-full w-full max-w-2xl rounded-none">
        <DrawerHeader>
          <DrawerTitle>Templates and saved practice plans</DrawerTitle>
          <DrawerDescription>
            Reuse a plan when you are not building today from the latest data.
          </DrawerDescription>
        </DrawerHeader>
        <div className="grid gap-4 overflow-y-auto px-4 pb-6 lg:grid-cols-2">
          <TemplatesPanel templates={templates} onUseTemplate={onUseTemplate} />
          <SavedPlansPanel plans={savedPlans} onLoad={onLoadSavedPlan} />
        </div>
        <div className="shrink-0 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerClose asChild>
            <Button type="button" variant="outline" className="min-h-11 w-full">
              Close panel
            </Button>
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function TemplatesPanel({
  templates,
  onUseTemplate,
}: {
  templates: PracticeTemplateView[];
  onUseTemplate: (template: PracticeTemplateView) => void;
}) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold">Templates</p>
      {templates.slice(0, 5).map((template) => (
        <Button
          key={template.id}
          type="button"
          variant="outline"
          onClick={() => onUseTemplate(template)}
          className="h-auto w-full flex-col items-stretch justify-start whitespace-normal bg-card/70 p-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <span className="block text-sm font-semibold">{template.title}</span>
          <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
            {template.description}
          </span>
        </Button>
      ))}
    </div>
  );
}

function SavedPlansPanel({
  plans,
  onLoad,
}: {
  plans: SavedPracticePlan[];
  onLoad: (plan: SavedPracticePlan) => void;
}) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold">Saved plans</p>
      {plans.length > 0 ? (
        plans.slice(0, 5).map((plan) => (
          <Button
            key={plan.id}
            type="button"
            variant="outline"
            onClick={() => onLoad(plan)}
            className="h-auto w-full flex-col items-stretch justify-start whitespace-normal bg-card/70 p-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold">{plan.title}</span>
              <Badge
                variant={
                  plan.status === "analysed" || plan.status === "completed" ? "default" : "outline"
                }
              >
                {plan.status}
              </Badge>
            </span>
            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
              {plan.totalBalls ? `${plan.totalBalls} balls | ` : ""}
              {plan.timeMinutes} min | {plan.focusClubs.join(", ") || "Baseline"}
            </span>
          </Button>
        ))
      ) : (
        <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          No saved user plans yet.
        </div>
      )}
    </div>
  );
}

function CompactSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {label}
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-10 w-full min-w-0 normal-case tracking-normal">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-b border-border px-3 py-2.5 even:border-l md:border-b-0 md:border-l-0">
      <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function shortTarget(target: string) {
  return target.length > 28 ? `${target.slice(0, 27).trimEnd()}...` : target;
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-card/60 p-2.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm leading-5 text-foreground">{value}</p>
    </div>
  );
}

function blockTone(type: PracticeBlock["type"]) {
  switch (type) {
    case "warmup":
    case "warmup_round":
      return "bg-[var(--status-information-surface)] text-[var(--status-information-foreground)] hover:bg-[var(--status-information-surface)]";
    case "scoring":
    case "short_game":
    case "putting":
      return "bg-[var(--status-success-surface)] text-[var(--status-success-foreground)] hover:bg-[var(--status-success-surface)]";
    case "speed":
      return "bg-[var(--status-warning-surface)] text-[var(--status-warning-foreground)] hover:bg-[var(--status-warning-surface)]";
    case "random":
    case "test":
      return "bg-secondary text-secondary-foreground hover:bg-secondary";
    default:
      return "bg-muted text-foreground hover:bg-muted";
  }
}

function importStatusTone(status: PracticeBlockImportStatus) {
  return cn(
    status === "matched_from_upload" &&
      "border-[var(--status-success-border)] bg-[var(--status-success-surface)] text-[var(--status-success-foreground)]",
    status === "needs_more_data" &&
      "border-[var(--status-warning-border)] bg-[var(--status-warning-surface)] text-[var(--status-warning-foreground)]",
    status === "no_matching_shots" && "border-border bg-muted text-foreground",
    status === "waiting_for_upload" && "border-border bg-muted text-foreground",
    status === "not_scored" && "border-border bg-muted text-foreground",
  );
}

function practiceDecisionAction(
  decision: NonNullable<PracticeComparison>["decisions"][number] | null,
) {
  if (!decision || decision.actualBalls === 0) {
    return "Upload matching shots";
  }

  switch (decision.decision) {
    case "maintain":
      return "Move to maintenance";
    case "move_down":
      return "Reduce priority";
    case "repeat_once":
      return "Repeat once";
    case "keep_priority":
      return "Keep priority";
  }
}

function practiceComparisonResultTone(
  result: NonNullable<PracticeComparison>["decisions"][number]["result"],
) {
  return cn(
    result === "passed" &&
      "border-[var(--status-success-border)] bg-[var(--status-success-surface)] text-[var(--status-success-foreground)]",
    result === "mixed" &&
      "border-[var(--status-warning-border)] bg-[var(--status-warning-surface)] text-[var(--status-warning-foreground)]",
    result === "failed" &&
      "border-[var(--status-error-border)] bg-[var(--status-error-surface)] text-destructive",
    result === "insufficient_data" && "border-border bg-muted text-foreground",
  );
}

function practiceComparisonCardTone(
  result: NonNullable<PracticeComparison>["decisions"][number]["result"],
) {
  return cn(
    result === "passed" && "border-l-[var(--status-success-border)]",
    result === "mixed" && "border-l-[var(--status-warning-border)]",
    result === "failed" && "border-l-[var(--status-error-border)]",
    result === "insufficient_data" && "border-l-border",
  );
}

function practicePlanWithEditedBlocks(plan: PracticePlan, blocks: PracticeBlock[]): PracticePlan {
  const resequencedBlocks = blocks.map((blockItem, index) => ({
    ...blockItem,
    order: index + 1,
  }));
  const totalBalls = totalBallsForBlocks(resequencedBlocks);
  const focusClubs = focusClubsForBlocks(resequencedBlocks);
  const focusLabel = focusClubs.map((club) => club.toUpperCase()).join(", ") || "today's priority";

  return {
    ...plan,
    id: undefined,
    status: "draft",
    totalBalls,
    focusClubs,
    title: editedPracticePlanTitle(plan, resequencedBlocks),
    summary:
      totalBalls === null
        ? `${plan.estimatedTimeMinutes}-minute edited session built around ${focusLabel}.`
        : `${totalBalls}-ball edited session built around ${focusLabel}.`,
    blocks: resequencedBlocks,
  };
}

function updatePracticeBlockBalls(block: PracticeBlock, value: number): PracticeBlock {
  const ballCount = normalizeEditedBallCount(value, editablePracticeBlockBalls(block));
  const withVolume = {
    ...block,
    ballCount,
    timeMinutes: estimateBlockMinutes(block, ballCount),
  };

  return retargetPracticeBlock(withVolume, ballCount);
}

function updatePracticeBlockBallsWithinTotal(
  blocks: PracticeBlock[],
  blockId: string,
  value: number,
  targetTotal: number | null,
): PracticeBlock[] {
  const blockIndex = blocks.findIndex((block) => block.id === blockId);

  if (blockIndex < 0) {
    return blocks;
  }

  if (targetTotal === null || blocks.length <= 1) {
    return blocks.map((block) =>
      block.id === blockId ? updatePracticeBlockBalls(block, value) : block,
    );
  }

  const selectedBlock = blocks[blockIndex];
  const otherBlockCount = blocks.length - 1;
  const selectedBallCount = normalizeEditedBallCount(
    value,
    editablePracticeBlockBalls(selectedBlock),
  );
  const maxSelectedBalls = Math.max(1, targetTotal - otherBlockCount);
  const cappedSelectedBalls = Math.min(selectedBallCount, maxSelectedBalls);
  const remainingBalls = Math.max(otherBlockCount, targetTotal - cappedSelectedBalls);
  const otherBlocks = blocks.filter((block) => block.id !== blockId);
  const rebalancedOtherBlocks = redistributePracticeBalls(otherBlocks, remainingBalls);
  let nextOtherIndex = 0;

  return blocks.map((block) => {
    if (block.id === blockId) {
      return updatePracticeBlockBalls(block, cappedSelectedBalls);
    }

    const nextBlock = rebalancedOtherBlocks[nextOtherIndex] ?? block;
    nextOtherIndex += 1;
    return nextBlock;
  });
}

function redistributePracticeBalls(blocks: PracticeBlock[], targetTotal: number): PracticeBlock[] {
  if (blocks.length === 0) {
    return blocks;
  }

  const nextCounts = blocks.map(editablePracticeBlockBalls);
  let delta = targetTotal - nextCounts.reduce((total, count) => total + count, 0);

  while (delta > 0) {
    const targetIndex = indexOfSmallestCount(nextCounts);
    nextCounts[targetIndex] += 1;
    delta -= 1;
  }

  while (delta < 0) {
    const targetIndex = indexOfLargestReducibleCount(nextCounts);

    if (targetIndex < 0) {
      break;
    }

    nextCounts[targetIndex] -= 1;
    delta += 1;
  }

  return blocks.map((block, index) => updatePracticeBlockBalls(block, nextCounts[index] ?? 1));
}

function practicePlanImageDataUrl(plan: PracticePlan) {
  return renderPracticePlanImageCanvas(plan).toDataURL("image/png");
}

function downloadPracticePlanImage(
  dataUrl: string,
  plan: PracticePlan,
  savedPlanId: string | null,
) {
  const anchor = document.createElement("a");
  const datePart = safePracticeImageFilePart(plan.createdAt.slice(0, 10) || "practice");
  const idPart = safePracticeImageFilePart(savedPlanId ?? plan.id ?? "plan");

  anchor.href = dataUrl;
  anchor.download = `lm-world-tour-practice-${datePart}-${idPart}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function renderPracticePlanImageCanvas(plan: PracticePlan) {
  const width = 1200;
  const blockHeight = 178;
  const height = practicePlanImageHeight(plan);
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;

  const context = canvas.getContext("2d");

  if (!context) {
    return canvas;
  }

  context.scale(scale, scale);
  context.textBaseline = "top";
  context.fillStyle = "#f6f4e7";
  context.fillRect(0, 0, width, height);

  drawCanvasRoundRect(context, 32, 32, width - 64, 178, 24, "#0b5130");
  drawCanvasText(context, "LM WORLD TOUR", {
    x: 64,
    y: 60,
    maxWidth: 500,
    lineHeight: 22,
    font: "700 18px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#bde7c4",
  });
  drawCanvasText(context, "Practice reference", {
    x: 64,
    y: 90,
    maxWidth: 500,
    lineHeight: 46,
    font: "700 42px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#ffffff",
  });
  drawCanvasText(context, plan.title, {
    x: 64,
    y: 143,
    maxWidth: 700,
    lineHeight: 26,
    maxLines: 2,
    font: "500 22px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#ecfdf3",
  });

  const plannedVolume =
    plan.totalBalls === null ? `${plan.estimatedTimeMinutes} min` : `${plan.totalBalls} balls`;
  drawCanvasRoundRect(context, 906, 68, 214, 104, 16, "#ffffff1f", "#ffffff55");
  drawCanvasText(context, "PLANNED", {
    x: 932,
    y: 88,
    maxWidth: 160,
    lineHeight: 18,
    font: "700 14px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#d9fbe3",
  });
  drawCanvasText(context, plannedVolume, {
    x: 932,
    y: 112,
    maxWidth: 160,
    lineHeight: 34,
    font: "700 32px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#ffffff",
  });

  const focus = plan.focusClubs.map((club) => club.toUpperCase()).join(", ") || "Practice";
  const metricY = 236;
  const metricWidth = 344;
  drawPracticeImageMetric(
    context,
    "Time",
    `${plan.estimatedTimeMinutes} min`,
    48,
    metricY,
    metricWidth,
  );
  drawPracticeImageMetric(context, "Focus", focus, 428, metricY, metricWidth);
  drawPracticeImageMetric(context, "Status", "Saved plan", 808, metricY, metricWidth);

  let y = 340;
  for (const block of plan.blocks) {
    drawPracticeImageBlock(context, block, y, width - 96, blockHeight - 18);
    y += blockHeight;
  }

  drawCanvasRoundRect(context, 48, height - 76, width - 96, 44, 12, "#e7f4dc", "#b6d4a6");
  drawCanvasText(
    context,
    "After practice: upload the matching Rapsodo or launch-monitor session so scores come from shot data.",
    {
      x: 68,
      y: height - 64,
      maxWidth: width - 136,
      lineHeight: 20,
      maxLines: 1,
      font: "600 16px system-ui, -apple-system, Segoe UI, sans-serif",
      color: "#194d2b",
    },
  );

  return canvas;
}

function practicePlanImageHeight(plan: PracticePlan) {
  return 440 + plan.blocks.length * 178 + 96;
}

function drawPracticeImageMetric(
  context: CanvasRenderingContext2D,
  label: string,
  value: string,
  x: number,
  y: number,
  width: number,
) {
  drawCanvasRoundRect(context, x, y, width, 70, 14, "#ffffff", "#d7d2bc");
  drawCanvasText(context, label.toUpperCase(), {
    x: x + 20,
    y: y + 14,
    maxWidth: width - 40,
    lineHeight: 16,
    maxLines: 1,
    font: "700 13px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#61715f",
  });
  drawCanvasText(context, value, {
    x: x + 20,
    y: y + 36,
    maxWidth: width - 40,
    lineHeight: 22,
    maxLines: 1,
    font: "700 20px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#11180f",
  });
}

function drawPracticeImageBlock(
  context: CanvasRenderingContext2D,
  block: PracticeBlock,
  y: number,
  width: number,
  height: number,
) {
  const x = 48;
  const balls = block.ballCount === null ? `${block.timeMinutes} min` : `${block.ballCount} balls`;
  const blockLabel = `Block ${block.order} | ${block.type.replace("_", " ")} | ${balls}`;

  drawCanvasRoundRect(context, x, y, width, height, 18, "#ffffff", "#d7d2bc");
  drawCanvasRoundRect(context, x + 18, y + 18, 232, 34, 10, "#e3f4e4", "#b8d9bd");
  drawCanvasText(context, blockLabel, {
    x: x + 34,
    y: y + 25,
    maxWidth: 200,
    lineHeight: 18,
    maxLines: 1,
    font: "700 15px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#15552e",
  });
  drawCanvasText(context, block.title, {
    x: x + 272,
    y: y + 18,
    maxWidth: width - 296,
    lineHeight: 28,
    maxLines: 1,
    font: "700 25px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#11180f",
  });
  drawCanvasText(context, `Clubs: ${formatClubList(block.clubs)}`, {
    x: x + 272,
    y: y + 52,
    maxWidth: width - 296,
    lineHeight: 20,
    maxLines: 1,
    font: "600 16px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#61715f",
  });
  drawCanvasText(context, `Target: ${block.successTarget}`, {
    x: x + 24,
    y: y + 82,
    maxWidth: width - 48,
    lineHeight: 22,
    maxLines: 2,
    font: "600 17px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#194d2b",
  });
  drawCanvasText(context, `How: ${block.drill}`, {
    x: x + 24,
    y: y + 126,
    maxWidth: width - 48,
    lineHeight: 22,
    maxLines: 2,
    font: "500 17px system-ui, -apple-system, Segoe UI, sans-serif",
    color: "#182016",
  });
}

function drawCanvasRoundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
  stroke?: string,
) {
  const right = x + width;
  const bottom = y + height;

  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(right - radius, y);
  context.quadraticCurveTo(right, y, right, y + radius);
  context.lineTo(right, bottom - radius);
  context.quadraticCurveTo(right, bottom, right - radius, bottom);
  context.lineTo(x + radius, bottom);
  context.quadraticCurveTo(x, bottom, x, bottom - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
  context.fillStyle = fill;
  context.fill();

  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 1;
    context.stroke();
  }
}

function drawCanvasText(
  context: CanvasRenderingContext2D,
  text: string,
  options: CanvasTextOptions,
) {
  const lines = wrapCanvasText(context, text, options);

  context.font = options.font;
  context.fillStyle = options.color;

  lines.forEach((line, index) => {
    context.fillText(line, options.x, options.y + index * options.lineHeight);
  });

  return options.y + lines.length * options.lineHeight;
}

function wrapCanvasText(
  context: CanvasRenderingContext2D,
  text: string,
  options: CanvasTextOptions,
) {
  context.font = options.font;
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;

    if (context.measureText(candidate).width <= options.maxWidth) {
      line = candidate;
      continue;
    }

    if (line) {
      lines.push(line);
    }

    line = word;
  }

  if (line) {
    lines.push(line);
  }

  if (!options.maxLines || lines.length <= options.maxLines) {
    return lines.length > 0 ? lines : [""];
  }

  const visibleLines = lines.slice(0, options.maxLines);
  const lastIndex = visibleLines.length - 1;
  visibleLines[lastIndex] = truncateCanvasText(
    context,
    visibleLines[lastIndex] ?? "",
    options.maxWidth,
  );

  return visibleLines;
}

function truncateCanvasText(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  let nextText = text;

  while (nextText.length > 0 && context.measureText(`${nextText}...`).width > maxWidth) {
    nextText = nextText.slice(0, -1).trimEnd();
  }

  return `${nextText}...`;
}

function safePracticeImageFilePart(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "practice"
  );
}

function applyPracticeDrillSuggestion(
  block: PracticeBlock,
  suggestionId: string,
  options: PracticeDrillSuggestion[],
): PracticeBlock {
  const suggestion = options.find((item) => item.id === suggestionId) ?? null;

  if (!suggestion) {
    return block;
  }

  const ballCount = normalizeEditedBallCount(
    editablePracticeBlockBalls(block),
    editablePracticeBlockBalls(block),
  );
  const nextBlock = {
    ...block,
    type: suggestion.type,
    title: suggestion.title,
    clubs: suggestion.clubs ?? block.clubs,
    ballCount,
    timeMinutes: estimateBlockMinutes({ ...block, type: suggestion.type }, ballCount),
    purpose: suggestion.purpose,
    drill: suggestion.drill,
    successTarget: suggestion.successTarget,
    recordPrompt: suggestion.recordPrompt,
    scoringRules: {
      ...suggestion.scoringRules,
      evidenceMode:
        suggestion.scoringRules.evidenceMode ??
        (suggestion.type === "speed" ? "manual" : "launch_monitor"),
    },
  };

  return retargetPracticeBlock(nextBlock, ballCount);
}

function buildPracticeDrillOptionsByBlock(blocks: PracticeBlock[]): PracticeDrillOptionsByBlock {
  return Object.fromEntries(blocks.map((block) => [block.id, buildPracticeDrillOptions(block)]));
}

function buildPracticeDrillOptions(block: PracticeBlock): PracticeDrillSuggestion[] {
  return [originalPracticeDrillOption(block), ...buildPracticeDrillAlternatives(block).slice(0, 3)];
}

function originalPracticeDrillOption(block: PracticeBlock): PracticeDrillSuggestion {
  return {
    id: "original-agenda",
    label: `Original agenda - ${cleanEditedBlockTitle(block.title)}`,
    source: "original",
    type: block.type,
    title: block.title,
    clubs: block.clubs,
    purpose: block.purpose,
    drill: block.drill,
    successTarget: block.successTarget,
    recordPrompt: block.recordPrompt,
    scoringRules: block.scoringRules,
  };
}

function selectedPracticeDrillOptionId(block: PracticeBlock, options: PracticeDrillSuggestion[]) {
  return options.find((option) => practiceDrillOptionMatchesBlock(option, block))?.id ?? "";
}

function nextPracticeDrillSuggestion(block: PracticeBlock, options: PracticeDrillSuggestion[]) {
  const currentIndex = options.findIndex((option) =>
    practiceDrillOptionMatchesBlock(option, block),
  );
  const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % options.length : 0;

  return options[nextIndex] ?? null;
}

function practiceDrillOptionMatchesBlock(option: PracticeDrillSuggestion, block: PracticeBlock) {
  return (
    option.type === block.type &&
    normalizeText(cleanEditedBlockTitle(option.title)) ===
      normalizeText(cleanEditedBlockTitle(block.title))
  );
}

function buildPracticeDrillAlternatives(block: PracticeBlock): PracticeDrillSuggestion[] {
  const balls = block.ballCount ?? Math.max(1, Math.round(block.timeMinutes * 1.5));
  const clubs = block.clubs.length > 0 ? block.clubs : ["7i"];
  const primaryClub = clubs[0] ?? "7i";
  const clubLabel = formatClubList(clubs);
  const universal = buildUniversalPracticeDrillAlternatives(block, balls);
  const alternatives: PracticeDrillSuggestion[] = [];

  if (block.type === "warmup" || block.type === "warmup_round") {
    alternatives.push(
      playableSuggestion({
        id: "warmup-tempo-ladder",
        label: "Tempo ladder",
        type: "warmup",
        title: "Tempo ladder warm-up",
        clubs,
        balls,
        targetRate: 0.75,
        purpose: "Find rhythm and strike before the scored blocks.",
        drill: `Move from half-speed wedges to stock ${formatClubCode(primaryClub)} swings. Call playable before checking the result.`,
        recordPrompt: "Playable count, tempo feel, and first repeated strike miss.",
      }),
      playableSuggestion({
        id: "warmup-contact-map",
        label: "Contact map",
        type: "warmup",
        title: "Contact map",
        clubs,
        balls,
        targetRate: 0.7,
        purpose: "See whether strike location is ready before chasing direction.",
        drill: `Rotate ${clubLabel}. Mark strike, start line, and whether the ball would stay in play.`,
        recordPrompt: "Strike location, playable count, and any heavy or thin pattern.",
      }),
    );
  }

  if (block.type === "baseline") {
    alternatives.push(
      baselineSuggestion({
        id: "baseline-stock-check",
        label: "Stock check",
        title: "Baseline check",
        clubs,
        balls,
        purpose: "Check whether today matches the latest data before changing anything.",
        drill: `Alternate ${clubLabel}. Normal stock swings only.`,
        recordPrompt: "Start line, carry miss, and whether the pattern matches the last import.",
      }),
      playableSuggestion({
        id: "baseline-dispersion-scan",
        label: "Dispersion scan",
        type: "baseline",
        title: "Dispersion scan",
        clubs,
        balls,
        targetRate: 0.65,
        purpose: "Find the day's biggest miss before the priority work.",
        drill: `Hit one ball with each club in order: ${clubLabel}. Score playable and note the first big miss.`,
        recordPrompt: "Playable count, big miss direction, and carry feel.",
      }),
    );
  }

  if (block.type === "scoring" || block.type === "short_game") {
    alternatives.push(
      scoringSuggestion({
        id: "scoring-wedge-ladder",
        label: "Wedge ladder",
        title: `${formatClubCode(primaryClub)} wedge ladder`,
        clubs,
        balls,
        targetRate: 0.65,
        purpose: "Turn the scoring-zone opportunity into measured carry control.",
        drill: `Split the block between full, three-quarter and half ${formatClubCode(primaryClub)} shots.`,
        recordPrompt: "Carry, offline, and whether the shot was full, three-quarter, or half.",
      }),
      scoringSuggestion({
        id: "scoring-random-windows",
        label: "Random windows",
        title: "Random wedge windows",
        clubs,
        balls,
        targetRate: 0.6,
        purpose: "Make scoring practice less grooved and more course-like.",
        drill: `Change distance or flight every ball with ${clubLabel}. Do not repeat the same shot twice.`,
        recordPrompt: "Target window, carry result, and whether distance control held up.",
      }),
      playableSuggestion({
        id: "scoring-up-and-down",
        label: "Up-and-down",
        type: "short_game",
        title: "Up-and-down rehearsal",
        clubs,
        balls,
        targetRate: 0.6,
        purpose: "Move the block toward one-ball scoring decisions.",
        drill:
          "Play each ball as a new short-game problem. Change lie, landing spot, or trajectory every rep.",
        recordPrompt: "Up-and-down result, landing spot, and miss pattern.",
      }),
    );
  }

  if (block.type === "putting") {
    alternatives.push(
      puttingSuggestion({
        id: "putting-start-gate",
        label: "Start gate",
        title: "Putting start gate",
        balls,
        targetRate: 0.7,
        purpose: "Clean up start line before moving into distance control.",
        drill: "Set a start gate and roll sets of three from the same face alignment.",
        recordPrompt: "Gate hits, pushes, pulls, and speed notes.",
      }),
      puttingSuggestion({
        id: "putting-pace-ladder",
        label: "Pace ladder",
        title: "Pace ladder",
        balls,
        targetRate: 0.65,
        purpose: "Make lag putting measurable without turning it into mechanics.",
        drill: "Roll balls to three distances and score finishes inside the intended pace zone.",
        recordPrompt: "Distance, leave distance, and short or long bias.",
      }),
    );
  }

  if (block.type === "speed") {
    alternatives.push(
      playableSuggestion({
        id: "speed-controlled-ladder",
        label: "Controlled speed",
        type: "speed",
        title: "Controlled speed ladder",
        clubs,
        balls,
        targetRate: 0.7,
        purpose: "Build speed without losing strike or start line.",
        drill: "Move from 80% to 90% to full intent, only stepping up after playable contact.",
        recordPrompt: "Club speed, playable strike, and where speed started leaking.",
      }),
      playableSuggestion({
        id: "speed-sequence-reset",
        label: "Sequence reset",
        type: "speed",
        title: "Sequence reset",
        clubs,
        balls,
        targetRate: 0.65,
        purpose: "Keep speed work athletic without chasing one-off numbers.",
        drill:
          "Alternate a rehearsal swing with one measured swing. Stop after any two poor strikes in a row.",
        recordPrompt: "Peak speed, average speed, and strike quality.",
      }),
    );
  }

  if (block.type === "random" || block.type === "test") {
    alternatives.push(
      pointsSuggestion({
        id: "random-scoring-finish",
        label: "Random finish",
        title: "Randomised scoring finish",
        clubs,
        balls,
        purpose: "Transfer the range work into one-ball course decisions.",
        drill: `Random club every ball: ${clubLabel}. One routine, one shot, then change club.`,
        recordPrompt: "One point for playable, one bonus for target corridor.",
      }),
      playableSuggestion({
        id: "random-fairway-green",
        label: "Fairway or green",
        type: "random",
        title: "Fairway or green challenge",
        clubs,
        balls,
        targetRate: 0.65,
        purpose: "Pressure-test the plan against course-style targets.",
        drill: `Call fairway or green before each shot with ${clubLabel}. Full reset between balls.`,
        recordPrompt: "Target call, playable result, and decision quality.",
      }),
    );
  }

  const driverLike = block.clubs.some((club) => normalizeText(club).includes("driver"));

  alternatives.push(
    corridorSuggestion({
      id: "technical-start-line",
      label: "Start-line gate",
      title: `${technicalTitlePrefix(block)} ${driverLike ? "delivery" : "start line"}`,
      clubs,
      balls,
      targetRate: 0.6,
      maxMissRate: 0.12,
      purpose: block.purpose,
      drill: driverLike
        ? "Neutral delivery window. Track path and face-to-path, but only score playable shots."
        : "Start-line gate. Pick a clear start window and hit stock swings only.",
      recordPrompt: "Corridor hits, big misses, and one miss pattern note.",
    }),
    playableSuggestion({
      id: "technical-strike-ladder",
      label: "Strike ladder",
      type: "technical",
      title: `${technicalTitlePrefix(block)} strike ladder`,
      clubs,
      balls,
      targetRate: 0.7,
      purpose: "Prioritise centred contact before judging the flight.",
      drill: `Hit ${formatClubCode(primaryClub)} in small sets. Move on only after two playable strikes in a row.`,
      recordPrompt: "Strike quality, playable count, and the first miss after a good pair.",
    }),
    corridorSuggestion({
      id: "technical-pressure-corridor",
      label: "Pressure corridor",
      title: `${technicalTitlePrefix(block)} pressure corridor`,
      clubs,
      balls,
      targetRate: 0.55,
      maxMissRate: 0.15,
      purpose: "Make the same priority measurable under a little pressure.",
      drill: `Every miss restarts the mini-set. Complete three clean reps with ${formatClubCode(primaryClub)} before changing target.`,
      recordPrompt: "Clean sets, big misses, and the miss that broke the set.",
    }),
  );

  const mixedAlternatives = [...alternatives.slice(0, 2), ...universal, ...alternatives.slice(2)];

  return uniquePracticeDrillAlternatives(block, mixedAlternatives).slice(0, 3);
}

function buildUniversalPracticeDrillAlternatives(
  block: PracticeBlock,
  balls: number,
): PracticeDrillSuggestion[] {
  return [
    corridorSuggestion({
      id: "alt-7i-start-gate",
      label: "7I start gate",
      title: "7I start-line gate",
      clubs: ["7i"],
      balls,
      targetRate: 0.62,
      maxMissRate: 0.12,
      purpose: "Use a neutral mid-iron to check whether start line is the real issue today.",
      drill:
        "Pick a tight start window with 7I. Reset after every ball and ignore distance unless strike collapses.",
      recordPrompt: "Start-line hits, big misses, and whether contact stayed neutral.",
    }),
    playableSuggestion({
      id: "alt-driver-fairway-finder",
      label: "Driver finder",
      type: "technical",
      title: "Driver fairway finder",
      clubs: ["driver"],
      balls,
      targetRate: 0.65,
      purpose: "Pressure-test tee-shot safety without letting speed dominate the session.",
      drill:
        "Hit driver to a fairway-width target. Score only playable starts and stop after two penalty misses.",
      recordPrompt: "Playable starts, penalty misses, and the safest tee-shot feel.",
    }),
    scoringSuggestion({
      id: "alt-wedge-distance-windows",
      label: "Wedge windows",
      title: "SW distance windows",
      clubs: ["sw", "gw", "pw"],
      balls,
      targetRate: 0.65,
      purpose: "Move the block into scoring control with different clubs and shorter targets.",
      drill: "Rotate SW, GW and PW through three carry windows. Change target every shot.",
      recordPrompt: "Carry window, miss side, and whether distance control tightened.",
    }),
    pointsSuggestion({
      id: "alt-nine-shot-course-test",
      label: "Course test",
      title: "Nine-shot course test",
      clubs: ["driver", "7i", "sw", "putter"],
      balls,
      purpose: "Check whether the session transfers into one-ball course decisions.",
      drill: "Play tee shot, approach, wedge and putt patterns as if each ball starts a new hole.",
      recordPrompt: "One point for playable, one bonus for choosing the right shot.",
    }),
  ];
}

function uniquePracticeDrillAlternatives(
  original: PracticeBlock,
  alternatives: PracticeDrillSuggestion[],
) {
  const seen = new Set([practiceDrillIdentity(original)]);

  return alternatives.filter((alternative) => {
    const identity = practiceDrillIdentity(alternative);

    if (seen.has(identity)) {
      return false;
    }

    seen.add(identity);
    return true;
  });
}

function practiceDrillIdentity(drill: Pick<PracticeBlock, "type" | "title">) {
  return `${drill.type}:${normalizeText(cleanEditedBlockTitle(drill.title))}`;
}

function playableSuggestion({
  id,
  label,
  type,
  title,
  clubs,
  balls,
  targetRate,
  purpose,
  drill,
  recordPrompt,
}: {
  id: string;
  label: string;
  type: PracticeBlock["type"];
  title: string;
  clubs: string[];
  balls: number;
  targetRate: number;
  purpose: string;
  drill: string;
  recordPrompt: string;
}): PracticeDrillSuggestion {
  const target = Math.max(1, Math.ceil(balls * targetRate));

  return {
    id,
    label,
    source: "alternative",
    type,
    title,
    clubs,
    purpose,
    drill,
    successTarget: `${target} of ${balls} playable.`,
    recordPrompt,
    scoringRules: {
      metric: "playable",
      target,
    },
  };
}

function baselineSuggestion({
  id,
  label,
  title,
  clubs,
  balls,
  purpose,
  drill,
  recordPrompt,
}: {
  id: string;
  label: string;
  title: string;
  clubs: string[];
  balls: number;
  purpose: string;
  drill: string;
  recordPrompt: string;
}): PracticeDrillSuggestion {
  const target = Math.max(1, Math.ceil(balls * 0.6));

  return {
    id,
    label,
    source: "alternative",
    type: "baseline",
    title,
    clubs,
    purpose,
    drill,
    successTarget: `${target} playable or inside carry target.`,
    recordPrompt,
    scoringRules: {
      metric: "baseline",
      target,
    },
  };
}

function corridorSuggestion({
  id,
  label,
  title,
  clubs,
  balls,
  targetRate,
  maxMissRate,
  purpose,
  drill,
  recordPrompt,
}: {
  id: string;
  label: string;
  title: string;
  clubs: string[];
  balls: number;
  targetRate: number;
  maxMissRate: number;
  purpose: string;
  drill: string;
  recordPrompt: string;
}): PracticeDrillSuggestion {
  const target = Math.max(1, Math.ceil(balls * targetRate));
  const maxBigMisses = Math.max(1, Math.floor(balls * maxMissRate));

  return {
    id,
    label,
    source: "alternative",
    type: "technical",
    title,
    clubs,
    purpose,
    drill,
    successTarget: `${target} of ${balls} start inside the corridor. No more than ${maxBigMisses} big misses.`,
    recordPrompt,
    scoringRules: {
      metric: "corridor",
      target,
      maxBigMisses,
    },
  };
}

function scoringSuggestion({
  id,
  label,
  title,
  clubs,
  balls,
  targetRate,
  purpose,
  drill,
  recordPrompt,
}: {
  id: string;
  label: string;
  title: string;
  clubs: string[];
  balls: number;
  targetRate: number;
  purpose: string;
  drill: string;
  recordPrompt: string;
}): PracticeDrillSuggestion {
  const target = Math.max(1, Math.ceil(balls * targetRate));

  return {
    id,
    label,
    source: "alternative",
    type: "scoring",
    title,
    clubs,
    purpose,
    drill,
    successTarget: `${target} of ${balls} finish inside the carry window.`,
    recordPrompt,
    scoringRules: {
      metric: "carry_ladder",
      target,
    },
  };
}

function puttingSuggestion({
  id,
  label,
  title,
  balls,
  targetRate,
  purpose,
  drill,
  recordPrompt,
}: {
  id: string;
  label: string;
  title: string;
  balls: number;
  targetRate: number;
  purpose: string;
  drill: string;
  recordPrompt: string;
}): PracticeDrillSuggestion {
  const target = Math.max(1, Math.ceil(balls * targetRate));

  return {
    id,
    label,
    source: "alternative",
    type: "putting",
    title,
    clubs: ["putter"],
    purpose,
    drill,
    successTarget: `${target} of ${balls} finish inside the target zone.`,
    recordPrompt,
    scoringRules: {
      metric: "putting",
      target,
    },
  };
}

function pointsSuggestion({
  id,
  label,
  title,
  clubs,
  balls,
  purpose,
  drill,
  recordPrompt,
}: {
  id: string;
  label: string;
  title: string;
  clubs: string[];
  balls: number;
  purpose: string;
  drill: string;
  recordPrompt: string;
}): PracticeDrillSuggestion {
  const target = Math.max(1, Math.round(balls * 1.35));

  return {
    id,
    label,
    source: "alternative",
    type: "random",
    title,
    clubs,
    purpose,
    drill,
    successTarget: `${target}+ points from ${balls * 2} possible.`,
    recordPrompt,
    scoringRules: {
      metric: "points",
      target,
    },
  };
}

function retargetPracticeBlock(block: PracticeBlock, balls: number): PracticeBlock {
  const metric = block.scoringRules.metric;

  if (metric === "points") {
    const target = Math.max(1, Math.round(balls * 1.35));

    return {
      ...block,
      successTarget: `${target}+ points from ${balls * 2} possible.`,
      scoringRules: { ...block.scoringRules, target },
    };
  }

  if (metric === "carry_ladder") {
    const target = Math.max(1, Math.ceil(balls * 0.65));

    return {
      ...block,
      successTarget: `${target} of ${balls} finish inside the carry window.`,
      scoringRules: { ...block.scoringRules, target },
    };
  }

  if (metric === "corridor") {
    const target = Math.max(1, Math.ceil(balls * 0.6));
    const maxBigMisses = Math.max(1, Math.floor(balls * 0.12));

    return {
      ...block,
      successTarget: `${target} of ${balls} start inside the corridor. No more than ${maxBigMisses} big misses.`,
      scoringRules: { ...block.scoringRules, target, maxBigMisses },
    };
  }

  if (metric === "baseline") {
    const target = Math.max(1, Math.ceil(balls * 0.6));

    return {
      ...block,
      successTarget: `${target} playable or inside carry target.`,
      scoringRules: { ...block.scoringRules, target },
    };
  }

  if (metric === "putting") {
    const target = Math.max(1, Math.ceil(balls * 0.7));

    return {
      ...block,
      successTarget: `${target} of ${balls} finish inside the target zone.`,
      scoringRules: { ...block.scoringRules, target },
    };
  }

  const targetRate = block.type === "warmup" || block.type === "warmup_round" ? 0.75 : 0.7;
  const target = Math.max(1, Math.ceil(balls * targetRate));

  return {
    ...block,
    successTarget: `${target} of ${balls} playable.`,
    scoringRules: { ...block.scoringRules, target },
  };
}

function editedPracticePlanTitle(plan: PracticePlan, blocks: PracticeBlock[]) {
  const mainBlock =
    blocks.find((block) => /main priority/i.test(block.title)) ??
    blocks.find((block) => block.type === "technical") ??
    blocks.find((block) => block.type !== "warmup" && block.type !== "warmup_round") ??
    blocks[0] ??
    null;

  return mainBlock ? cleanEditedBlockTitle(mainBlock.title) : plan.title;
}

function totalBallsForBlocks(blocks: PracticeBlock[]) {
  if (blocks.some((block) => block.ballCount === null)) {
    return null;
  }

  return blocks.reduce((total, block) => total + (block.ballCount ?? 0), 0);
}

function focusClubsForBlocks(blocks: PracticeBlock[]) {
  const seen = new Set<string>();
  const clubs: string[] = [];
  const orderedBlocks = [
    ...blocks.filter(
      (block) =>
        block.type !== "warmup" && block.type !== "warmup_round" && block.type !== "baseline",
    ),
    ...blocks.filter((block) => block.type === "baseline"),
    ...blocks.filter((block) => block.type === "warmup" || block.type === "warmup_round"),
  ];

  for (const block of orderedBlocks) {
    for (const club of block.clubs) {
      const normalized = normalizeText(club);

      if (!normalized || seen.has(normalized)) {
        continue;
      }

      seen.add(normalized);
      clubs.push(club);
    }
  }

  return clubs.slice(0, 6);
}

function estimateBlockMinutes(block: PracticeBlock, balls: number) {
  if (block.type === "warmup" || block.type === "warmup_round") {
    return Math.max(5, Math.round(balls * 0.6));
  }

  if (block.type === "random" || block.type === "test") {
    return Math.max(5, Math.round(balls * 0.8));
  }

  if (block.type === "putting" || block.type === "short_game") {
    return Math.max(5, Math.round(balls * 0.65));
  }

  return Math.max(5, Math.round(balls * 0.5));
}

function editablePracticeBlockBalls(block: PracticeBlock) {
  return block.ballCount ?? Math.max(1, Math.round(block.timeMinutes * 1.5));
}

function indexOfSmallestCount(counts: number[]) {
  return counts.reduce(
    (lowestIndex, count, index) => (count < counts[lowestIndex] ? index : lowestIndex),
    0,
  );
}

function indexOfLargestReducibleCount(counts: number[]) {
  return counts.reduce((largestIndex, count, index) => {
    if (count <= 1) {
      return largestIndex;
    }

    if (largestIndex < 0 || count > counts[largestIndex]) {
      return index;
    }

    return largestIndex;
  }, -1);
}

function normalizeEditedBallCount(value: number, fallback: number) {
  const nextValue = Number.isFinite(value) ? Math.round(value) : fallback;

  return Math.min(200, Math.max(1, nextValue));
}

function technicalTitlePrefix(block: PracticeBlock) {
  const title = cleanEditedBlockTitle(block.title);
  const titleBase = title
    .replace(/\s+(start line|delivery|strike ladder|pressure corridor)$/i, "")
    .trim();

  if (
    titleBase &&
    !/^main priority$/i.test(titleBase) &&
    !/^secondary priority$/i.test(titleBase)
  ) {
    return titleBase;
  }

  return block.clubs[0] ? formatClubCode(block.clubs[0]) : "Priority";
}

function cleanEditedBlockTitle(title: string) {
  return title
    .replace(/^main priority:\s*/i, "")
    .replace(/^secondary priority:\s*/i, "")
    .trim();
}

function formatClubList(clubs: string[]) {
  return clubs.map(formatClubCode).join(", ") || "the selected club";
}

function formatClubCode(club: string) {
  return club.toUpperCase();
}

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function scoreFromSavedPlan(saved: SavedPracticePlan): PracticeScore {
  const score = saved.result?.practiceScore ?? saved.score ?? 0;

  return {
    score,
    completionPercent: score,
    verdict: saved.result?.verdict ?? "Practice imported",
    nextAction: saved.result?.nextAction ?? "Review the imported block matches.",
    mainPriority: score >= 75 ? "improved" : score >= 55 ? "mixed" : "missed",
    transfer: score >= 75 ? "strong" : score >= 55 ? "mixed" : "missed",
  };
}
