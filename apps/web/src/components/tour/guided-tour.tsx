"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type TourPlacement = "top" | "bottom" | "left" | "right" | "center";

export interface TourStep {
  id: string;
  target?: string;
  title: string;
  subtitle?: string;
  body: ReactNode;
  placement?: TourPlacement;
  /** Centered card with no spotlight (welcome modals). */
  modal?: boolean;
  /** Larger welcome-style modal — first step only. */
  modalSize?: "default" | "hero";
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface GuidedTourProps {
  steps: TourStep[];
  stepIndex: number;
  onStepChange: (index: number) => void;
  onComplete: () => void;
  onSkip: () => void;
  finishLabel?: string;
}

const PAD = 10;
const TOOLTIP_GAP = 14;
const VIEWPORT_PAD = 16;

function queryTarget(selector: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(
    `[data-tour="${selector}"]`,
  );
  for (const node of nodes) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return node;
  }
  return nodes[0] ?? null;
}

function measureRect(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  return {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
  };
}

function clampTooltip(
  left: number,
  top: number,
  width: number,
  height: number,
): { left: number; top: number } {
  const maxLeft = window.innerWidth - width - VIEWPORT_PAD;
  const maxTop = window.innerHeight - height - VIEWPORT_PAD;
  return {
    left: Math.min(Math.max(VIEWPORT_PAD, left), Math.max(VIEWPORT_PAD, maxLeft)),
    top: Math.min(Math.max(VIEWPORT_PAD, top), Math.max(VIEWPORT_PAD, maxTop)),
  };
}

export function GuidedTour({
  steps,
  stepIndex,
  onStepChange,
  onComplete,
  onSkip,
  finishLabel = "Finish",
}: GuidedTourProps) {
  const step = steps[stepIndex];
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ left: number; top: number } | null>(
    null,
  );
  const [tooltipSize, setTooltipSize] = useState({ width: 320, height: 180 });
  const tooltipRef = useRef<HTMLDivElement>(null);
  const isLast = stepIndex === steps.length - 1;
  const isFirst = stepIndex === 0;

  const updateLayout = useCallback(() => {
    if (!step || step.modal) {
      setTargetRect(null);
      setTooltipPos(null);
      return;
    }

    const el = step.target ? queryTarget(step.target) : null;
    if (!el) {
      setTargetRect(null);
      setTooltipPos(null);
      return;
    }

    el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });

    window.setTimeout(() => {
      const rect = measureRect(el);
      setTargetRect(rect);

      const tw = tooltipRef.current?.offsetWidth ?? tooltipSize.width;
      const th = tooltipRef.current?.offsetHeight ?? tooltipSize.height;
      const placement = step.placement ?? "bottom";

      let left = rect.left + rect.width / 2 - tw / 2;
      let top = rect.top + rect.height + TOOLTIP_GAP;

      switch (placement) {
        case "top":
          top = rect.top - th - TOOLTIP_GAP;
          break;
        case "left":
          left = rect.left - tw - TOOLTIP_GAP;
          top = rect.top + rect.height / 2 - th / 2;
          break;
        case "right":
          left = rect.left + rect.width + TOOLTIP_GAP;
          top = rect.top + rect.height / 2 - th / 2;
          break;
        case "bottom":
        default:
          left = rect.left + rect.width / 2 - tw / 2;
          top = rect.top + rect.height + TOOLTIP_GAP;
          break;
      }

      setTooltipPos(clampTooltip(left, top, tw, th));
    }, 320);
  }, [step, tooltipSize.height, tooltipSize.width]);

  useLayoutEffect(() => {
    updateLayout();
  }, [updateLayout, stepIndex]);

  /** Keep highlighted targets crisp — above dim overlay, below tooltip portal layer. */
  useEffect(() => {
    if (!step?.target || step.modal) return;
    const el = queryTarget(step.target);
    if (!el) return;

    const elevated: Array<{ node: HTMLElement; zIndex: string; position: string }> = [];

    const boostNode = (node: HTMLElement, z: string) => {
      elevated.push({
        node,
        zIndex: node.style.zIndex,
        position: node.style.position,
      });
      const computed = window.getComputedStyle(node);
      if (computed.position === "static") {
        node.style.position = "relative";
      }
      node.style.zIndex = z;
    };

    boostNode(el, "240");

    // Fixed sidebar/header ancestors trap z-index — lift them above the tour overlay.
    let ancestor = el.parentElement;
    while (ancestor) {
      const computed = window.getComputedStyle(ancestor);
      if (computed.position === "fixed" || computed.position === "sticky") {
        boostNode(ancestor, "245");
      }
      ancestor = ancestor.parentElement;
    }

    return () => {
      for (const { node, zIndex, position } of elevated) {
        node.style.zIndex = zIndex;
        node.style.position = position;
      }
    };
  }, [step]);

  useEffect(() => {
    const onResize = () => updateLayout();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [updateLayout]);

  useEffect(() => {
    if (!tooltipRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setTooltipSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    ro.observe(tooltipRef.current);
    return () => ro.disconnect();
  }, [stepIndex]);

  useEffect(() => {
    updateLayout();
  }, [tooltipSize, updateLayout]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);

  const handleFinish = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    onComplete();
  }, [onComplete]);

  if (!step) return null;

  const isHeroModal = step.modal && step.modalSize === "hero";

  const spotlight =
    targetRect && !step.modal
      ? {
          top: targetRect.top - PAD,
          left: targetRect.left - PAD,
          width: targetRect.width + PAD * 2,
          height: targetRect.height + PAD * 2,
        }
      : null;

  return createPortal(
    <>
      {/* Dim + blur layer — targets sit at z-240 above this so they stay sharp */}
      <div className="pointer-events-none fixed inset-0 z-[230]" aria-hidden>
        <div
          className={cn(
            "absolute inset-0 bg-[#050505]/38 backdrop-blur-[3px]",
            step.modal && "bg-[#050505]/48 backdrop-blur-[4px]",
          )}
        />

        {spotlight && (
          <>
            <div
              className="absolute z-[5] rounded-xl transition-all duration-300 ease-out"
              style={{
                top: spotlight.top,
                left: spotlight.left,
                width: spotlight.width,
                height: spotlight.height,
                boxShadow: "0 0 0 9999px rgba(5, 5, 5, 0.42)",
              }}
            />
            <div
              className="animate-tour-spotlight absolute z-[6] rounded-xl border-[3px] transition-all duration-300 ease-out"
              style={{
                top: spotlight.top,
                left: spotlight.left,
                width: spotlight.width,
                height: spotlight.height,
              }}
            />
          </>
        )}
      </div>

      {/* Tooltip — separate fixed layer above highlighted targets */}
      <div className="fixed inset-0 z-[260] pointer-events-none" aria-live="polite">
      <div
        ref={tooltipRef}
        className={cn(
          "pointer-events-auto absolute z-[20] rounded-2xl border border-[#F6B317]/25 bg-[#0c0c0e]/95 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-all duration-300",
          isHeroModal
            ? "left-1/2 top-1/2 w-[min(480px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 p-6 sm:p-8"
            : "w-[min(340px,calc(100vw-2rem))] p-5",
          step.modal && !isHeroModal && "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
        )}
        style={
          !step.modal && tooltipPos
            ? { left: tooltipPos.left, top: tooltipPos.top }
            : undefined
        }
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
      >
        {isHeroModal ? (
          <>
            <div className="flex items-start justify-end">
              <button
                type="button"
                onClick={onSkip}
                className="-mr-1 -mt-1 rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-300"
                aria-label="Skip tour"
              >
                <X className="size-4" />
              </button>
            </div>

            <header className="-mt-2 border-b border-white/[0.06] pb-5">
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#F6B317]/70 uppercase">
                Step {stepIndex + 1} of {steps.length}
              </p>
              <h2
                id="tour-title"
                className="mt-4 font-heading text-2xl font-bold leading-tight tracking-tight text-white sm:text-[1.75rem]"
              >
                {step.title}
              </h2>
              {step.subtitle && (
                <p className="mt-2 text-base font-medium leading-snug text-[#FFD970]/90">
                  {step.subtitle}
                </p>
              )}
            </header>

            <div className="mt-5 space-y-3 text-sm leading-relaxed text-zinc-400">
              {step.body}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#F6B317]/70 uppercase">
                Step {stepIndex + 1} of {steps.length}
              </p>
              <button
                type="button"
                onClick={onSkip}
                className="rounded-md p-1 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-300"
                aria-label="Skip tour"
              >
                <X className="size-4" />
              </button>
            </div>

            <h2
              id="tour-title"
              className="mt-2 font-heading text-lg font-semibold text-white"
            >
              {step.title}
            </h2>
            <div className="mt-2 text-sm leading-relaxed text-zinc-400">
              {step.body}
            </div>
          </>
        )}

        <div className={cn("flex items-center justify-between gap-3", isHeroModal ? "mt-7" : "mt-5")}>
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-300"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => onStepChange(stepIndex - 1)}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/[0.08] px-3 text-xs font-semibold text-zinc-300 transition-colors hover:bg-white/[0.04]"
              >
                <ChevronLeft className="size-3.5" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) handleFinish();
                else onStepChange(stepIndex + 1);
              }}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-gradient-to-r from-[#FFD970] to-[#F6B317] px-4 text-xs font-semibold text-[#050505] transition-all hover:brightness-110"
            >
              {isLast ? finishLabel : isFirst && step.modal ? "Start tour" : "Next"}
              {!isLast && !(isFirst && step.modal) && (
                <ChevronRight className="size-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
      </div>
    </>,
    document.body,
  );
}
