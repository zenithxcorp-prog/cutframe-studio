export function drawSyntheticTalkingHead(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  isSpeaking: boolean,
  isRawView: boolean
): void {
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, isRawView ? "#1A1A1D" : "#15171C");
  bgGrad.addColorStop(0.55, "#111216");
  bgGrad.addColorStop(1, "#0B0C0E");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle practical studio key-light backdrop
  const halo = ctx.createRadialGradient(
    width * 0.5,
    height * 0.34,
    width * 0.04,
    width * 0.5,
    height * 0.34,
    width * 0.55
  );
  halo.addColorStop(0, isRawView ? "rgba(180,180,190,0.12)" : "rgba(37,99,235,0.18)");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Studio acoustic wall slats
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  const slatCount = 12;
  const slatW = width / (slatCount * 2);
  for (let i = 0; i < slatCount; i++) {
    ctx.fillRect(i * slatW * 2 + slatW * 0.5, 0, slatW * 0.65, height);
  }

  // Head & shoulders centered on eye-line (32% from top)
  const bob = Math.sin(time * 2.2) * (height * 0.004);
  const cx = width * 0.5;
  const eyeY = height * 0.32 + bob;
  const unit = Math.min(width, height);
  const headR = unit * 0.145;

  // Shoulders / hoodie silhouette
  ctx.fillStyle = "#1E222A";
  ctx.beginPath();
  ctx.ellipse(cx, eyeY + headR * 2.35, headR * 2.25, headR * 1.45, 0, Math.PI, 0);
  ctx.fill();

  // Neck
  ctx.fillStyle = "#C69372";
  ctx.fillRect(cx - headR * 0.32, eyeY + headR * 0.72, headR * 0.64, headR * 0.65);

  // Face oval
  ctx.fillStyle = "#D4A383";
  ctx.beginPath();
  ctx.ellipse(cx, eyeY + headR * 0.06, headR * 0.84, headR * 1.02, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair cap
  ctx.fillStyle = "#171717";
  ctx.beginPath();
  ctx.ellipse(cx, eyeY - headR * 0.48, headR * 0.87, headR * 0.58, 0, Math.PI, 0);
  ctx.fill();

  // Eyes with natural blink every ~3.6s
  const blinkPhase = time % 3.6;
  const eyeH = blinkPhase > 3.48 ? headR * 0.02 : headR * 0.095;
  ctx.fillStyle = "#141414";
  ctx.beginPath();
  ctx.ellipse(cx - headR * 0.31, eyeY, headR * 0.085, eyeH, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + headR * 0.31, eyeY, headR * 0.085, eyeH, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated mouth responding to active speech
  const mouthOpen = isSpeaking
    ? headR * (0.04 + Math.abs(Math.sin(time * 17) * Math.cos(time * 7.3)) * 0.14)
    : headR * 0.02;
  ctx.fillStyle = "#4A2323";
  ctx.beginPath();
  ctx.ellipse(cx, eyeY + headR * 0.48, headR * 0.22, mouthOpen, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lavalier mic clip on collar
  ctx.fillStyle = "#0A0A0A";
  ctx.fillRect(cx - headR * 0.12, eyeY + headR * 1.48, headR * 0.24, headR * 0.16);
  ctx.fillStyle = isSpeaking ? "#16A34A" : "#71717A";
  ctx.beginPath();
  ctx.arc(cx, eyeY + headR * 1.56, headR * 0.032, 0, Math.PI * 2);
  ctx.fill();
}
