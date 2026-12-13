import type { ThemePalette } from '../hooks/useThemePalette';
import type { MatchAwardsResult } from './awards';
import {
  PODIUM_STAMPS,
  type PodiumStampPayload,
} from '../hooks/useRoomReactions';
import type { Player } from '../types/game';

interface GeneratePodiumImageParams {
  players: Player[];
  awards: MatchAwardsResult;
  roomCode: string;
  totalRounds: number;
  theme: ThemePalette;
  stamps?: PodiumStampPayload[];
}

interface CanvasPalette {
  bg: string;
  stripe: string;
  shadow: string;
  surface: string;
  soft: string;
  border: string;
  ink: string;
  muted: string;
  gold: string;
  goldText: string;
  green: string;
  coral: string;
  isNight: boolean;
}

const PALETTES: Record<ThemePalette, CanvasPalette> = {
  blue: {
    bg: '#F4F9FD',
    stripe: 'rgba(167, 211, 240, 0.28)',
    shadow: '#C3DDF0',
    surface: '#FFFDF9',
    soft: '#E5F2FB',
    border: '#5A4A42',
    ink: '#3A2F2A',
    muted: '#786860',
    gold: '#EAB308',
    goldText: '#262322',
    green: '#2E8B57',
    coral: '#E05A47',
    isNight: false,
  },
  pink: {
    bg: '#FDF4F7',
    stripe: 'rgba(243, 183, 201, 0.28)',
    shadow: '#EBC4D1',
    surface: '#FFFDF9',
    soft: '#FCE9EF',
    border: '#5A4A42',
    ink: '#3A2F2A',
    muted: '#786860',
    gold: '#EAB308',
    goldText: '#262322',
    green: '#2E8B57',
    coral: '#E05A47',
    isNight: false,
  },
  green: {
    bg: '#F3FAF5',
    stripe: 'rgba(166, 214, 179, 0.28)',
    shadow: '#C2DFCA',
    surface: '#FFFDF9',
    soft: '#E6F5EA',
    border: '#4D4A42',
    ink: '#3A2F2A',
    muted: '#786860',
    gold: '#EAB308',
    goldText: '#262322',
    green: '#2E8B57',
    coral: '#E05A47',
    isNight: false,
  },
  night: {
    bg: '#1A1E29',
    stripe: 'rgba(66, 70, 92, 0.28)',
    shadow: '#11141C',
    surface: '#242834',
    soft: '#2D3140',
    border: '#626478',
    ink: '#F5EFE4',
    muted: '#C2BCB2',
    gold: '#EEBC3E',
    goldText: '#262322',
    green: '#50C282',
    coral: '#F27866',
    isNight: true,
  },
};

const WIDTH = 1080;
const HEIGHT = 1350;

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
): void {
  const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function drawTactileBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number | [number, number, number, number],
  fill: string,
  border: string,
  shadow: string,
  shadowOffset = 7
): void {
  // Sombra dura pastel
  ctx.save();
  drawRoundedRect(ctx, x, y + shadowOffset, w, h, radius);
  ctx.fillStyle = shadow;
  ctx.fill();
  ctx.restore();

  // Corpo + borda
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.restore();
}

function drawCircularAvatar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  palette: CanvasPalette,
  accentBg: string
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy + 4, radius, 0, Math.PI * 2);
  ctx.fillStyle = palette.shadow;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = palette.surface;
  ctx.fill();

  const grad = ctx.createRadialGradient(cx, cy + radius * 0.15, 2, cx, cy, radius);
  grad.addColorStop(0, `${accentBg}55`);
  grad.addColorStop(1, palette.surface);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.clip();
  if (img) {
    const pad = radius * 0.08;
    const drawSize = (radius - pad) * 2;
    ctx.drawImage(img, cx - drawSize / 2, cy - drawSize / 2, drawSize, drawSize);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.border;
  ctx.stroke();
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Gera um PNG vertical 1080x1350px (4:5) pronto para compartilhar no WhatsApp / Instagram Stories
 * usando apenas HTML5 Canvas API e as artes locais em aquarela.
 */
export async function generatePodiumImageBlob({
  players,
  awards,
  roomCode,
  totalRounds,
  theme,
  stamps = [],
}: GeneratePodiumImageParams): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => window.setTimeout(resolve, 1200)),
    ]);
  }

  const palette = PALETTES[theme] ?? PALETTES.blue;

  // Coleta todas as URLs de arte necessárias
  const neededSrcs = new Set<string>(['/art/twig.webp', '/art/badge-crown.webp']);
  const stampSrcById = new Map(PODIUM_STAMPS.map((s) => [s.id, s.src]));
  stamps.forEach((st) => {
    if (st.stampId === 'text') return;
    const src = stampSrcById.get(st.stampId);
    if (src) neededSrcs.add(src);
  });
  players.forEach((p) => neededSrcs.add(`/art/${p.avatar_bird}.webp`));
  awards.ranking.slice(0, 3).forEach((r) => neededSrcs.add(`/art/${r.player.avatar_bird}.webp`));
  awards.awards.forEach((a) =>
    a.winners.slice(0, 2).forEach((w) => neededSrcs.add(`/art/${w.avatar_bird}.webp`))
  );
  if (awards.pairAwards.soulmates) {
    awards.pairAwards.soulmates.players.forEach((p) =>
      neededSrcs.add(`/art/${p.avatar_bird}.webp`)
    );
  }
  if (awards.pairAwards.opposites) {
    awards.pairAwards.opposites.players.forEach((p) =>
      neededSrcs.add(`/art/${p.avatar_bird}.webp`)
    );
  }

  const entries = await Promise.all(
    Array.from(neededSrcs).map(async (src) => [src, await loadImageSafe(src)] as const)
  );
  const imgMap = new Map<string, HTMLImageElement | null>(entries);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponível neste navegador.');
  }

  // 1. Fundo quadriculado gingham pastel
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const tile = 54;
  ctx.fillStyle = palette.stripe;
  for (let x = 0; x < WIDTH; x += tile) {
    ctx.fillRect(x, 0, tile / 2, HEIGHT);
  }
  for (let y = 0; y < HEIGHT; y += tile) {
    ctx.fillRect(0, y, WIDTH, tile / 2);
  }

  // Estrelinhas suaves no tema Noite Estrelada
  if (palette.isNight) {
    const stars = [
      [110, 120, 9, '#F7E7B4'],
      [250, 74, 6, '#DCE8FF'],
      [840, 88, 8, '#F7E7B4'],
      [965, 165, 6, '#DCE8FF'],
      [88, 420, 7, '#F7E7B4'],
      [995, 450, 8, '#F7E7B4'],
      [95, 980, 6, '#DCE8FF'],
      [985, 1020, 7, '#F7E7B4'],
      [190, 1270, 7, '#F7E7B4'],
      [890, 1265, 6, '#DCE8FF'],
    ] as const;
    stars.forEach(([sx, sy, sr, sc]) => drawStar(ctx, sx, sy, sr, sc));
  }

  // Galhinhos em aquarela nos 4 cantos
  const twigImg = imgMap.get('/art/twig.webp');
  if (twigImg) {
    const twigW = 190;
    const twigH = 190;
    const drawCornerTwig = (x: number, y: number, flipX: boolean, flipY: boolean, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x + (flipX ? twigW : 0), y + (flipY ? twigH : 0));
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      ctx.drawImage(twigImg, 0, 0, twigW, twigH);
      ctx.restore();
    };
    drawCornerTwig(12, 12, true, true, 0.58);
    drawCornerTwig(WIDTH - twigW - 12, 12, false, true, 0.58);
    drawCornerTwig(12, HEIGHT - twigH - 12, true, false, 0.72);
    drawCornerTwig(WIDTH - twigW - 12, HEIGHT - twigH - 12, false, false, 0.72);
  }

  // 2. Cabeçalho: "Voe Junto" + pílula de resumo
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = '800 72px "Bricolage Grotesque", system-ui, sans-serif';
  const partA = 'Voe ';
  const partB = 'Junto';
  const wA = ctx.measureText(partA).width;
  const wB = ctx.measureText(partB).width;
  const startX = (WIDTH - (wA + wB)) / 2;

  ctx.fillStyle = palette.ink;
  ctx.fillText(partA, startX, 106);

  ctx.fillStyle = '#5A4A42';
  ctx.fillText(partB, startX + wA, 110);
  ctx.fillStyle = palette.gold;
  ctx.fillText(partB, startX + wA, 106);
  ctx.restore();

  // Pílula de subtítulo
  const roundLabel =
    totalRounds > 0
      ? `${totalRounds} ${totalRounds === 1 ? 'rodada' : 'rodadas'}`
      : `${players.length} jogadores`;
  const subText = `Pódio Final  •  ${roundLabel}  •  Sala ${roomCode.toUpperCase()}`;
  ctx.save();
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  const subW = Math.min(720, ctx.measureText(subText).width + 58);
  const subX = (WIDTH - subW) / 2;
  drawTactileBox(ctx, subX, 156, subW, 48, 24, palette.surface, palette.border, palette.shadow, 4);
  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(subText, WIDTH / 2, 181);
  ctx.restore();

  // 3. Pódio Top 3 (ou Top 2 / Empate no Topo sem duplicar vencedores)
  const top1 = awards.ranking[0];
  const firstPlaceIds = new Set(
    awards.hasFirstPlaceTie
      ? awards.firstPlaceWinners.map((w) => w.id)
      : top1
      ? [top1.player.id]
      : []
  );
  const lowerRanks = awards.ranking.filter((r) => !firstPlaceIds.has(r.player.id));
  const top2 = lowerRanks[0];
  const top3 = lowerRanks[1];
  const podiumBaseY = 612;

  const drawPodiumSlot = (opts: {
    cx: number;
    stepW: number;
    stepH: number;
    rankLabel: string;
    name: string;
    birdsCount: number;
    birdId: string;
    accentColor: string;
    stepFill: string;
    isFirst: boolean;
    tiedWinners?: Player[];
  }) => {
    const stepX = opts.cx - opts.stepW / 2;
    const stepY = podiumBaseY - opts.stepH;
    drawTactileBox(
      ctx,
      stepX,
      stepY,
      opts.stepW,
      opts.stepH,
      [26, 26, 14, 14],
      opts.stepFill,
      palette.border,
      palette.shadow,
      7
    );

    // Texto dentro do degrau
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.isFirst ? palette.goldText : palette.ink;
    ctx.font = opts.isFirst
      ? '800 54px "Bricolage Grotesque", system-ui, sans-serif'
      : '800 42px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText(opts.rankLabel, opts.cx, stepY + opts.stepH * 0.4);

    ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = opts.isFirst ? palette.goldText : palette.muted;
    const birdStr = `${opts.birdsCount} ${opts.birdsCount === 1 ? 'pássaro' : 'pássaros'}`;
    ctx.fillText(birdStr, opts.cx, stepY + opts.stepH * 0.75);
    ctx.restore();

    // Apelido acima do degrau
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = palette.ink;
    ctx.font = opts.isFirst
      ? '800 30px "Bricolage Grotesque", system-ui, sans-serif'
      : '700 25px "Bricolage Grotesque", system-ui, sans-serif';
    const fittedName = fitText(ctx, opts.name, opts.stepW + 30);
    ctx.fillText(fittedName, opts.cx, stepY - 14);
    ctx.restore();

    // Avatar circular + arte real do pássaro (ou múltiplos avatares se empataram no 1º)
    const tiedList = opts.isFirst && opts.tiedWinners && opts.tiedWinners.length >= 2
      ? opts.tiedWinners.slice(0, 3)
      : null;
    const avatarRadius = tiedList ? 60 : opts.isFirst ? 76 : 58;
    const avatarCy = stepY - 56 - avatarRadius;

    if (tiedList) {
      const spacing = tiedList.length === 2 ? 96 : 74;
      const startAvatarX = opts.cx - ((tiedList.length - 1) * spacing) / 2;
      tiedList.forEach((winner, idx) => {
        const wImg = imgMap.get(`/art/${winner.avatar_bird}.webp`) ?? null;
        drawCircularAvatar(
          ctx,
          wImg,
          startAvatarX + idx * spacing,
          avatarCy,
          avatarRadius,
          palette,
          winner.color
        );
      });
    } else {
      const birdImg = imgMap.get(`/art/${opts.birdId}.webp`) ?? null;
      drawCircularAvatar(ctx, birdImg, opts.cx, avatarCy, avatarRadius, palette, opts.accentColor);
    }

    // Coroa em aquarela no 1º lugar
    if (opts.isFirst) {
      const crownImg = imgMap.get('/art/badge-crown.webp');
      if (crownImg) {
        ctx.save();
        ctx.translate(opts.cx, avatarCy - avatarRadius - 22);
        ctx.rotate(-0.14);
        ctx.drawImage(crownImg, -46, -42, 92, 92);
        ctx.restore();
      }
    }
  };

  if (top1 && top2 && top3) {
    drawPodiumSlot({
      cx: 235,
      stepW: 250,
      stepH: 138,
      rankLabel: `${top2.rank}º`,
      name: top2.player.name,
      birdsCount: top2.player.birds_count,
      birdId: top2.player.avatar_bird,
      accentColor: top2.player.color,
      stepFill: palette.surface,
      isFirst: false,
    });
    drawPodiumSlot({
      cx: 540,
      stepW: 286,
      stepH: 184,
      rankLabel: '1º',
      name: awards.hasFirstPlaceTie
        ? awards.firstPlaceWinners.map((w) => w.name).join(' & ')
        : top1.player.name,
      birdsCount: top1.player.birds_count,
      birdId: top1.player.avatar_bird,
      accentColor: top1.player.color,
      stepFill: palette.gold,
      isFirst: true,
      tiedWinners: awards.hasFirstPlaceTie ? awards.firstPlaceWinners : undefined,
    });
    drawPodiumSlot({
      cx: 845,
      stepW: 250,
      stepH: 108,
      rankLabel: `${top3.rank}º`,
      name: top3.player.name,
      birdsCount: top3.player.birds_count,
      birdId: top3.player.avatar_bird,
      accentColor: top3.player.color,
      stepFill: palette.soft,
      isFirst: false,
    });
  } else if (top1 && top2) {
    drawPodiumSlot({
      cx: 375,
      stepW: 286,
      stepH: 180,
      rankLabel: '1º',
      name: awards.hasFirstPlaceTie
        ? awards.firstPlaceWinners.map((w) => w.name).join(' & ')
        : top1.player.name,
      birdsCount: top1.player.birds_count,
      birdId: top1.player.avatar_bird,
      accentColor: top1.player.color,
      stepFill: palette.gold,
      isFirst: true,
      tiedWinners: awards.hasFirstPlaceTie ? awards.firstPlaceWinners : undefined,
    });
    drawPodiumSlot({
      cx: 705,
      stepW: 260,
      stepH: 134,
      rankLabel: `${top2.rank}º`,
      name: top2.player.name,
      birdsCount: top2.player.birds_count,
      birdId: top2.player.avatar_bird,
      accentColor: top2.player.color,
      stepFill: palette.surface,
      isFirst: false,
    });
  } else if (top1) {
    drawPodiumSlot({
      cx: 540,
      stepW: 340,
      stepH: 184,
      rankLabel: '1º',
      name: awards.hasFirstPlaceTie
        ? awards.firstPlaceWinners.map((w) => w.name).join(' & ')
        : top1.player.name,
      birdsCount: top1.player.birds_count,
      birdId: top1.player.avatar_bird,
      accentColor: top1.player.color,
      stepFill: palette.gold,
      isFirst: true,
      tiedWinners: awards.hasFirstPlaceTie ? awards.firstPlaceWinners : undefined,
    });
  }

  // 3.5 Carimbos colaborativos (figurinhas em aquarela e palavras manuscritas) deixados pela turma no pódio
  if (stamps.length > 0) {
    const areaX = 70;
    const areaY = 235;
    const areaW = WIDTH - 140;
    const areaH = 385;
    const noteBg = theme === 'night' ? '#3D3422' : '#FEF5C3';

    stamps.forEach((st) => {
      const cx = areaX + (st.xPercent / 100) * areaW;
      const cy = areaY + (st.yPercent / 100) * areaH;

      if (st.stampId === 'text') {
        const cleanWord = st.text?.trim();
        if (!cleanWord) return;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((st.rotation * Math.PI) / 180);
        ctx.globalAlpha = 0.96;
        ctx.shadowColor = 'rgba(58, 47, 42, 0.22)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 3;

        ctx.font = '800 28px "Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif';
        const fittedWord = fitText(ctx, cleanWord, 280);
        const boxW = Math.max(76, ctx.measureText(fittedWord).width + 32);
        const boxH = 48;

        drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 14);
        ctx.fillStyle = noteBg;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = palette.border;
        ctx.stroke();

        ctx.fillStyle = palette.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fittedWord, 0, 1);

        if (st.authorName) {
          ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
          const shortAuthor = fitText(ctx, st.authorName, 110);
          const tw = ctx.measureText(shortAuthor).width + 14;
          drawRoundedRect(ctx, -tw / 2, boxH / 2 - 6, tw, 22, 11);
          ctx.fillStyle = palette.surface;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = palette.border;
          ctx.stroke();

          ctx.fillStyle = palette.ink;
          ctx.fillText(shortAuthor, 0, boxH / 2 + 5);
        }
        ctx.restore();
        return;
      }

      const src = stampSrcById.get(st.stampId);
      const stampImg = src ? imgMap.get(src) : null;
      if (!stampImg) return;

      const drawSize = 84;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((st.rotation * Math.PI) / 180);
      ctx.globalAlpha = 0.93;
      ctx.shadowColor = 'rgba(58, 47, 42, 0.22)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.drawImage(stampImg, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

      // Assinatura manuscrita pequenininha abaixo do carimbo
      if (st.authorName) {
        ctx.shadowColor = 'transparent';
        ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
        const shortAuthor = fitText(ctx, st.authorName, 110);
        const tw = ctx.measureText(shortAuthor).width + 14;
        drawRoundedRect(ctx, -tw / 2, drawSize / 2 - 8, tw, 22, 11);
        ctx.fillStyle = palette.surface;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = palette.border;
        ctx.stroke();

        ctx.fillStyle = palette.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shortAuthor, 0, drawSize / 2 + 3);
      }
      ctx.restore();
    });
  }

  // 4. Grade 2x2 dos 4 prêmios individuais
  const gridX = 56;
  const gridY = 648;
  const cardW = 472;
  const cardH = 154;
  const gapX = 24;
  const gapY = 22;

  awards.awards.slice(0, 4).forEach((award, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = gridX + col * (cardW + gapX);
    const y = gridY + row * (cardH + gapY);

    drawTactileBox(ctx, x, y, cardW, cardH, 22, palette.surface, palette.border, palette.shadow, 5);

    // Barra de cor lateral discreta
    ctx.save();
    drawRoundedRect(ctx, x + 16, y + 18, 8, 42, 4);
    ctx.fillStyle = award.accentColor;
    ctx.fill();
    ctx.restore();

    // Título e subtítulo
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.ink;
    ctx.font = '800 25px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText(award.title, x + 36, y + 16);

    ctx.fillStyle = palette.muted;
    ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(fitText(ctx, award.subtitle, cardW - 56), x + 36, y + 48);
    ctx.restore();

    // Linha divisória
    ctx.save();
    ctx.strokeStyle = palette.isNight ? 'rgba(243,237,226,0.14)' : 'rgba(90,74,66,0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 20, y + 84);
    ctx.lineTo(x + cardW - 20, y + 84);
    ctx.stroke();
    ctx.restore();

    // Vencedor(es) + estatística
    const winner = award.winners[0];
    if (winner) {
      const wImg = imgMap.get(`/art/${winner.avatar_bird}.webp`) ?? null;
      drawCircularAvatar(ctx, wImg, x + 46, y + 118, 22, palette, winner.color);
    }

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.ink;
    ctx.font = '700 20px "Bricolage Grotesque", system-ui, sans-serif';
    const names =
      award.winners.length > 0
        ? award.winners.map((w) => w.name).join(', ')
        : 'Sem vencedor';
    ctx.fillText(fitText(ctx, names, 195), x + 80, y + 118);

    // Selo de stat à direita
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    const statFitted = fitText(ctx, award.statLabel, 175);
    const pillW = ctx.measureText(statFitted).width + 24;
    const pillX = x + cardW - pillW - 18;
    drawRoundedRect(ctx, pillX, y + 101, pillW, 34, 17);
    ctx.fillStyle = `${award.accentColor}2B`;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'center';
    ctx.fillText(statFitted, pillX + pillW / 2, y + 118);
    ctx.restore();
  });

  // 5. Conexões do Bando (Almas Gêmeas + Polos Opostos)
  const pairCards = [awards.pairAwards.soulmates, awards.pairAwards.opposites].filter(
    (p): p is NonNullable<typeof p> => p !== null
  );

  if (pairCards.length > 0) {
    const connY = 1012;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.ink;
    ctx.font = '800 28px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText('Conexões do Bando', WIDTH / 2, connY);
    ctx.restore();

    const pairCardY = 1044;
    const pairCardH = 194;
    const isSingle = pairCards.length === 1;
    const pCardW = isSingle ? 680 : 472;

    pairCards.forEach((pair, idx) => {
      const px = isSingle ? (WIDTH - pCardW) / 2 : gridX + idx * (pCardW + gapX);
      drawTactileBox(
        ctx,
        px,
        pairCardY,
        pCardW,
        pairCardH,
        24,
        palette.surface,
        palette.border,
        palette.shadow,
        6
      );

      // Tag de título
      ctx.save();
      ctx.font = '800 22px "Bricolage Grotesque", system-ui, sans-serif';
      const titleW = ctx.measureText(pair.title).width + 32;
      drawRoundedRect(ctx, px + 22, pairCardY + 18, titleW, 36, 18);
      ctx.fillStyle = `${pair.accentColor}30`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.border;
      ctx.stroke();
      ctx.fillStyle = palette.ink;
      ctx.textBaseline = 'middle';
      ctx.fillText(pair.title, px + 38, pairCardY + 36);
      ctx.restore();

      // Dois avatares lado a lado
      const [pA, pB] = pair.players;
      const imgA = imgMap.get(`/art/${pA.avatar_bird}.webp`) ?? null;
      const imgB = imgMap.get(`/art/${pB.avatar_bird}.webp`) ?? null;
      drawCircularAvatar(ctx, imgA, px + 56, pairCardY + 104, 30, palette, pA.color);
      drawCircularAvatar(ctx, imgB, px + 114, pairCardY + 104, 30, palette, pB.color);

      // Nomes + detalhe
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.ink;
      ctx.font = '800 24px "Bricolage Grotesque", system-ui, sans-serif';
      const pairNames = `${pA.name} & ${pB.name}`;
      ctx.fillText(fitText(ctx, pairNames, pCardW - 180), px + 160, pairCardY + 96);

      ctx.fillStyle = palette.muted;
      ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(fitText(ctx, pair.statLabel, pCardW - 44), px + 24, pairCardY + 162);
      ctx.restore();
    });
  }

  // 6. Rodapé discreto
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.muted;
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('voejunto.app', WIDTH / 2, 1296);
  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível gerar a imagem do pódio.'));
    }, 'image/png');
  });
}
