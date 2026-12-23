export type CourseTwinRenderQuality = "fallback" | "balanced" | "high";

export function courseTwin2dUrl(currentUrl: string, hole: number, mode: string, shotId?: string) {
  const url = new URL(currentUrl);
  url.searchParams.set("quality", "2d");
  url.searchParams.set("hole", String(hole));
  url.searchParams.set("mode", mode === "replay" ? "replay" : "strategy");
  if (mode === "replay" && shotId) url.searchParams.set("shot", shotId);
  else url.searchParams.delete("shot");
  return url.toString();
}

export type CourseTwinDeviceSignals = {
  override?: string | null;
  reducedMotion: boolean;
  saveData: boolean;
  effectiveType?: string | null;
  deviceMemoryGb?: number | null;
  hardwareConcurrency?: number | null;
  viewportWidth: number;
};

/** Colour + depth, two half-float histories and a quarter-size bloom buffer
 * cost just under 29 bytes per physical pixel. Reserve room for scenery. */
export function courseTwinFilmPixelLimit(device: CourseTwinDeviceSignals, high: boolean) {
  if (
    device.saveData ||
    device.reducedMotion ||
    (device.deviceMemoryGb ?? Infinity) <= 4 ||
    (device.hardwareConcurrency ?? Infinity) <= 4
  )
    return 0;
  return high && device.viewportWidth >= 1024 ? 3_200_000 : 1_100_000;
}

/** Ignore loading, tab switches and isolated stalls. Stop allocating the
 * optional buffers when a sustained run drops below real-time play. */
export class CourseTwinFrameBudget {
  private elapsed = 0;
  private slow = 0;
  private frames = 0;
  private warmup = 0;
  exceeded = false;

  sample(seconds: number) {
    if (this.exceeded || seconds <= 0 || seconds > 1) return;
    // Ignore the first shader compiles and the initial terrain upload.
    // Count frames, not time, so a few long uploads don't dominate a window.
    if (this.warmup < 2) {
      this.warmup += seconds;
      return;
    }
    this.elapsed += Math.min(seconds, 0.2);
    this.frames++;
    if (seconds > 1 / 28) this.slow++;
    if (this.elapsed >= 2.5) {
      this.exceeded = this.slow / this.frames > 0.7;
      this.elapsed = this.slow = this.frames = 0;
    }
  }
}

export function courseTwinRenderQuality(signals: CourseTwinDeviceSignals): CourseTwinRenderQuality {
  if (signals.override === "2d" || signals.override === "fallback") return "fallback";
  if (signals.override === "balanced") return "balanced";
  if (signals.override === "high") return "high";

  if (
    signals.reducedMotion ||
    signals.saveData ||
    signals.effectiveType === "slow-2g" ||
    signals.effectiveType === "2g"
  ) {
    return "fallback";
  }

  const constrainedMemory =
    signals.deviceMemoryGb !== null &&
    signals.deviceMemoryGb !== undefined &&
    signals.deviceMemoryGb <= 4;
  const constrainedCpu =
    signals.hardwareConcurrency !== null &&
    signals.hardwareConcurrency !== undefined &&
    signals.hardwareConcurrency <= 4;

  if (signals.viewportWidth <= 430 && constrainedMemory && constrainedCpu) return "fallback";
  if (signals.viewportWidth < 1024 || constrainedMemory || constrainedCpu) return "balanced";
  return "high";
}

export function browserCourseTwinDeviceSignals(): CourseTwinDeviceSignals {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      override: null,
      reducedMotion: false,
      saveData: false,
      effectiveType: null,
      deviceMemoryGb: null,
      hardwareConcurrency: null,
      viewportWidth: 1024,
    };
  }

  const navigatorWithHints = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };

  return {
    override: new URL(window.location.href).searchParams.get("quality"),
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    saveData: navigatorWithHints.connection?.saveData === true,
    effectiveType: navigatorWithHints.connection?.effectiveType ?? null,
    deviceMemoryGb: navigatorWithHints.deviceMemory ?? null,
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    viewportWidth: window.innerWidth,
  };
}
