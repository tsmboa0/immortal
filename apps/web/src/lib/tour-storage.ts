const TOUR_KEY_PREFIX = "immortal:dashboard-tour:v1";

export function isDashboardTourCompleted(creatorId: string): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(`${TOUR_KEY_PREFIX}:${creatorId}`) === "1";
}

export function markDashboardTourCompleted(creatorId: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(`${TOUR_KEY_PREFIX}:${creatorId}`, "1");
}
