import type { SafeZoneMode } from "@/types/studio";

export function drawSafeZoneOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mode: SafeZoneMode
): void {
  if (mode === "off") return;

  const topPct = mode === "strict-ads" ? 0.16 : 0.13;
  const bottomPct = mode === "strict-ads" ? 0.30 : mode === "ig-reels" ? 0.25 : 0.27;
  const rightPct = mode === "yt-shorts" || mode === "strict-ads" ? 0.17 : 0.14;
  const leftPct = 0.04;

  ctx.save();
  ctx.fillStyle = "rgba(220, 38, 38, 0.16)";
  ctx.fillRect(0, 0, width, height * topPct);
  ctx.fillRect(0, height * (1 - bottomPct), width, height * bottomPct);
  ctx.fillRect(width * (1 - rightPct), height * topPct, width * rightPct, height * (1 - topPct - bottomPct));

  // Inner safe box dashed guide
  const safeX = width * leftPct;
  const safeY = height * topPct;
  const safeW = width * (1 - leftPct - rightPct);
  const safeH = height * (1 - topPct - bottomPct);

  ctx.strokeStyle = "rgba(37, 99, 235, 0.85)";
  ctx.lineWidth = Math.max(2, width * 0.0025);
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(safeX, safeY, safeW, safeH);

  // Safe center vertical hairline (46.7% on YT Shorts / Strict Ads)
  const centerX = width * (mode === "yt-shorts" || mode === "strict-ads" ? 0.467 : 0.5);
  ctx.strokeStyle = "rgba(245, 245, 245, 0.35)";
  ctx.beginPath();
  ctx.moveTo(centerX, safeY);
  ctx.lineTo(centerX, safeY + safeH);
  ctx.stroke();

  // Mode badge
  ctx.setLineDash([]);
  const fontSize = Math.max(18, Math.round(width * 0.022));
  ctx.font = `600 ${fontSize}px ui-monospace, monospace`;
  ctx.fillStyle = "rgba(245, 245, 245, 0.85)";
  ctx.fillText(`SAFE ZONE: ${mode.toUpperCase()}`, safeX + 12, safeY + fontSize + 10);
  ctx.restore();
}
