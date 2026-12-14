import type { SafeZoneMode } from "@/types/studio";

export interface SafeZoneBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  safeCenterX: number;
  safeWidth: number;
  safeHeight: number;
}

export function getSafeZoneBox(mode: SafeZoneMode, width: number, height: number): SafeZoneBox {
  if (mode === "off") {
    return {
      left: width * 0.06,
      right: width * 0.94,
      top: height * 0.06,
      bottom: height * 0.94,
      safeCenterX: width * 0.5,
      safeWidth: width * 0.88,
      safeHeight: height * 0.88,
    };
  }

  const isShortsOrAds = mode === "yt-shorts" || mode === "strict-ads";
  const leftRatio = isShortsOrAds ? 0.111 : 0.08;
  const rightMarginRatio = isShortsOrAds ? 0.178 : 0.15;
  const topRatio = mode === "strict-ads" ? 0.15 : 0.14;
  const bottomMarginRatio = mode === "strict-ads" ? 0.35 : mode === "yt-shorts" ? 0.31 : 0.28;

  const left = Math.round(width * leftRatio);
  const right = Math.round(width * (1 - rightMarginRatio));
  const top = Math.round(height * topRatio);
  const bottom = Math.round(height * (1 - bottomMarginRatio));
  const safeCenterX = isShortsOrAds ? Math.round(width * 0.467) : Math.round((left + right) / 2);

  return {
    left,
    right,
    top,
    bottom,
    safeCenterX,
    safeWidth: Math.max(100, right - left),
    safeHeight: Math.max(100, bottom - top),
  };
}
