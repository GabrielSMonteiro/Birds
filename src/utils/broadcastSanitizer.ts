import { BIRD_LIST, type BirdId } from '../components/birds/BirdAvatar';
import {
  MAX_IMPOSTOR_ACCUSATION_LENGTH,
  type ImpostorVerdictSummary,
  type ImpostorVoteEntry,
  type MatchPearl,
  type ShameAccessory,
} from './chaosEngine';
import type { PerchKind } from './perchRanking';
import type {
  BirdCallPayload,
  BranchReactionKind,
  BranchReactionPayload,
  BroadcastReactionPayload,
  ImpostorRoundPayload,
  LeaderPrankPayload,
  PerchHoldPayload,
  PerchShakePayload,
  PerchTumblePayload,
  PlayerLeftPayload,
  PodiumStampId,
  PodiumStampPayload,
  ProtestBranchPayload,
  ReactionKey,
  SeagullEventState,
  SeagullOutcomePayload,
  ThrowableItem,
  ThrowItemPayload,
} from '../hooks/useRoomReactions';
import type { SecretHatQuestion } from './secretHat';
import { MAX_SECRET_QUESTION_LENGTH } from './secretHat';

const VALID_BIRD_IDS = new Set<string>(BIRD_LIST.map((b) => b.id));
const VALID_REACTION_KEYS = new Set<string>(['que', 'obvio', 'traidor', 'genio', 'nobando']);
const VALID_THROWABLES = new Set<string>(['tomato', 'paper', 'flower']);
const VALID_BRANCH_REACTIONS = new Set<string>(['laugh', 'what', 'genius']);
const VALID_STAMP_IDS = new Set<string>(['flower', 'star', 'crown', 'splat', 'cloud', 'text']);
const VALID_PERCH_KINDS = new Set<string>(['branch', 'ice', 'lilypad', 'fence', 'flower', 'ledge']);
const VALID_SHAME_ACCESSORIES = new Set<string>(['sleep_cap', 'clown_nose', 'dizzy_stars']);
const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Remove caracteres de controle e limita comprimento de strings vindas da rede */
export function sanitizeBroadcastText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeId(raw: unknown, maxLen = 80): string | null {
  const s = sanitizeBroadcastText(raw, maxLen);
  return s.length > 0 ? s : null;
}

export function sanitizeBirdId(raw: unknown): BirdId | null {
  if (typeof raw !== 'string') return null;
  return VALID_BIRD_IDS.has(raw) ? (raw as BirdId) : null;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

function clampFloat(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return Math.max(min, Math.min(max, raw));
}

export function sanitizeReactionPayload(raw: unknown): BroadcastReactionPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const reactionKey =
    typeof raw.reactionKey === 'string' && VALID_REACTION_KEYS.has(raw.reactionKey)
      ? (raw.reactionKey as ReactionKey)
      : null;
  if (!id || !reactionKey) return null;
  return {
    id,
    reactionKey,
    playerName: sanitizeBroadcastText(raw.playerName, 24) || 'Jogador',
    avatarBird: sanitizeBirdId(raw.avatarBird) ?? 'pombo',
  };
}

export function sanitizeBirdCallPayload(raw: unknown): BirdCallPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const playerId = sanitizeId(raw.playerId);
  const birdId = sanitizeBirdId(raw.birdId);
  if (!id || !playerId || !birdId) return null;
  return { id, playerId, birdId };
}

export function sanitizeThrowItemPayload(raw: unknown): ThrowItemPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const fromPlayerId = sanitizeId(raw.fromPlayerId);
  const toPlayerId = sanitizeId(raw.toPlayerId);
  const item =
    typeof raw.item === 'string' && VALID_THROWABLES.has(raw.item)
      ? (raw.item as ThrowableItem)
      : null;
  if (!id || !fromPlayerId || !toPlayerId || !item) return null;
  return { id, fromPlayerId, toPlayerId, item };
}

export function sanitizeProtestBranchPayload(raw: unknown): ProtestBranchPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const groupId = sanitizeId(raw.groupId, 120);
  const playerId = sanitizeId(raw.playerId);
  if (!id || !groupId || !playerId) return null;
  return {
    id,
    groupId,
    playerId,
    playerName: sanitizeBroadcastText(raw.playerName, 24) || 'Jogador',
  };
}

export function sanitizeBranchReactionPayload(raw: unknown): BranchReactionPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const groupId = sanitizeId(raw.groupId, 120);
  const kind =
    typeof raw.kind === 'string' && VALID_BRANCH_REACTIONS.has(raw.kind)
      ? (raw.kind as BranchReactionKind)
      : null;
  if (!id || !groupId || !kind) return null;
  return { id, groupId, kind, playerId: sanitizeId(raw.playerId) ?? 'anon' };
}

export function sanitizePodiumStampPayload(
  raw: unknown,
  maxTextLen: number
): PodiumStampPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const stampId =
    typeof raw.stampId === 'string' && VALID_STAMP_IDS.has(raw.stampId)
      ? (raw.stampId as PodiumStampId)
      : null;
  const xPercent = clampFloat(raw.xPercent, 8, 92);
  const yPercent = clampFloat(raw.yPercent, 10, 90);
  const authorId = sanitizeId(raw.authorId);
  if (!id || !stampId || xPercent === null || yPercent === null || !authorId) return null;

  const text = stampId === 'text' ? sanitizeBroadcastText(raw.text, maxTextLen) : undefined;
  if (stampId === 'text' && !text) return null;

  return {
    id,
    stampId,
    ...(text ? { text } : {}),
    xPercent: Math.round(xPercent * 10) / 10,
    yPercent: Math.round(yPercent * 10) / 10,
    rotation: clampInt(raw.rotation, -45, 45, 0),
    authorId,
    authorName: sanitizeBroadcastText(raw.authorName, 24) || 'Jogador',
  };
}

export function sanitizePlayerLeftPayload(raw: unknown): PlayerLeftPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id) ?? 'left';
  const playerId = sanitizeId(raw.playerId);
  const playerName = sanitizeBroadcastText(raw.playerName, 24);
  if (!playerId || !playerName) return null;
  return { id, playerId, playerName };
}

export function sanitizeSecretHatQuestion(raw: unknown): SecretHatQuestion | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const authorId = sanitizeId(raw.authorId);
  const text = sanitizeBroadcastText(raw.text, MAX_SECRET_QUESTION_LENGTH);
  if (!id || !authorId || text.length < 5) return null;
  return {
    id,
    text,
    authorId,
    authorName: sanitizeBroadcastText(raw.authorName, 24) || 'Jogador',
  };
}

export function sanitizeSeagullEvent(raw: unknown): SeagullEventState | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const leaderId = sanitizeId(raw.leaderId);
  if (!id || !leaderId) return null;
  return {
    id,
    leaderId,
    leaderName: sanitizeBroadcastText(raw.leaderName, 24) || 'Líder',
    clicks: clampInt(raw.clicks, 0, 50, 0),
    clicksNeeded: clampInt(raw.clicksNeeded, 1, 20, 2),
    durationMs: clampInt(raw.durationMs, 2000, 10000, 5200),
  };
}

export function sanitizeSeagullOutcome(raw: unknown): SeagullOutcomePayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const seagullId = sanitizeId(raw.seagullId) ?? id;
  const leaderId = sanitizeId(raw.leaderId);
  if (!id || !seagullId || !leaderId || typeof raw.scaredOff !== 'boolean') return null;
  const newLeaderBirds =
    typeof raw.newLeaderBirds === 'number' && Number.isFinite(raw.newLeaderBirds)
      ? clampInt(raw.newLeaderBirds, 0, 999, 0)
      : undefined;
  return {
    id,
    seagullId,
    scaredOff: raw.scaredOff,
    leaderId,
    leaderName: sanitizeBroadcastText(raw.leaderName, 24) || 'Líder',
    ...(newLeaderBirds !== undefined ? { newLeaderBirds } : {}),
  };
}

export function sanitizeLeaderPrank(raw: unknown): LeaderPrankPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const targetPlayerId = sanitizeId(raw.targetPlayerId);
  if (!id || !targetPlayerId) return null;
  return {
    id,
    fromName: sanitizeBroadcastText(raw.fromName, 24) || 'Jogador',
    targetPlayerId,
    forRoundNumber: clampInt(raw.forRoundNumber, 1, 999, 1),
  };
}

export function sanitizeShameAccessories(raw: unknown): Record<string, ShameAccessory> | null {
  if (!isRecord(raw)) return null;
  const clean: Record<string, ShameAccessory> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 24) break;
    if (FORBIDDEN_RECORD_KEYS.has(k)) continue;
    const pid = sanitizeId(k);
    if (!pid) continue;
    if (typeof v === 'string' && VALID_SHAME_ACCESSORIES.has(v)) {
      clean[pid] = v as ShameAccessory;
      count++;
    }
  }
  return clean;
}

export function sanitizeMatchPearl(raw: unknown): MatchPearl | null {
  if (!isRecord(raw)) return null;
  const answerText = sanitizeBroadcastText(raw.answerText, 120);
  const playerId = sanitizeId(raw.playerId);
  const playerName = sanitizeBroadcastText(raw.playerName, 24);
  const playerBird = sanitizeBirdId(raw.playerBird);
  if (!answerText || !playerId || !playerName || !playerBird) return null;
  return {
    answerText,
    playerId,
    playerName,
    playerBird,
    questionText: sanitizeBroadcastText(raw.questionText, 220),
    whatCount: clampInt(raw.whatCount, 1, 999, 1),
    roundNumber: clampInt(raw.roundNumber, 1, 999, 1),
  };
}

export function sanitizeImpostorRound(raw: unknown): ImpostorRoundPayload | null {
  if (!isRecord(raw)) return null;
  const impostorPlayerId = sanitizeId(raw.impostorPlayerId);
  const impostorQuestionText = sanitizeBroadcastText(raw.impostorQuestionText, 220);
  if (!impostorPlayerId || !impostorQuestionText || typeof raw.roundNumber !== 'number') {
    return null;
  }
  return {
    roundNumber: clampInt(raw.roundNumber, 1, 999, 1),
    impostorPlayerId,
    impostorName: sanitizeBroadcastText(raw.impostorName, 24) || 'Jogador',
    impostorQuestionText,
    majorityQuestionText: sanitizeBroadcastText(raw.majorityQuestionText, 220),
  };
}

export function sanitizeImpostorVote(raw: unknown): ImpostorVoteEntry | null {
  if (!isRecord(raw)) return null;
  const voterId = sanitizeId(raw.voterId);
  const suspectId = sanitizeId(raw.suspectId);
  if (!voterId || !suspectId || voterId === suspectId || typeof raw.roundNumber !== 'number') {
    return null;
  }
  const accusation = sanitizeBroadcastText(raw.accusation, MAX_IMPOSTOR_ACCUSATION_LENGTH);
  return {
    roundNumber: clampInt(raw.roundNumber, 1, 999, 1),
    voterId,
    voterName: sanitizeBroadcastText(raw.voterName, 24) || 'Jogador',
    suspectId,
    ...(accusation ? { accusation } : {}),
  };
}

export function sanitizeImpostorVerdict(raw: unknown): ImpostorVerdictSummary | null {
  if (!isRecord(raw)) return null;
  const impostorPlayerId = sanitizeId(raw.impostorPlayerId);
  const impostorQuestionText = sanitizeBroadcastText(raw.impostorQuestionText, 220);
  if (!impostorPlayerId || !impostorQuestionText || typeof raw.roundNumber !== 'number') {
    return null;
  }

  const votesBySuspectId: Record<string, number> = {};
  if (isRecord(raw.votesBySuspectId)) {
    let entries = 0;
    for (const [k, v] of Object.entries(raw.votesBySuspectId)) {
      if (entries >= 30) break;
      const cleanId = sanitizeId(k);
      if (!cleanId || FORBIDDEN_RECORD_KEYS.has(cleanId)) continue;
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        votesBySuspectId[cleanId] = clampInt(v, 0, 99, 0);
        entries += 1;
      }
    }
  }

  const topSuspectIds = Array.isArray(raw.topSuspectIds)
    ? raw.topSuspectIds
        .slice(0, 20)
        .map((id) => sanitizeId(id))
        .filter((id): id is string => id !== null)
    : [];

  const topSuspectNames = Array.isArray(raw.topSuspectNames)
    ? raw.topSuspectNames
        .slice(0, 20)
        .map((n) => sanitizeBroadcastText(n, 24))
        .filter((n) => n.length > 0)
    : [];

  const accusations = Array.isArray(raw.accusations)
    ? raw.accusations
        .slice(0, 8)
        .map((item) => {
          if (!isRecord(item)) return null;
          const text = sanitizeBroadcastText(item.text, MAX_IMPOSTOR_ACCUSATION_LENGTH);
          if (!text) return null;
          return {
            voterName: sanitizeBroadcastText(item.voterName, 24) || 'Jogador',
            suspectName: sanitizeBroadcastText(item.suspectName, 24) || 'Suspeito',
            text,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  return {
    roundNumber: clampInt(raw.roundNumber, 1, 999, 1),
    impostorPlayerId,
    impostorName: sanitizeBroadcastText(raw.impostorName, 24) || 'Jogador',
    impostorQuestionText,
    majorityQuestionText: sanitizeBroadcastText(raw.majorityQuestionText, 220),
    caught: Boolean(raw.caught),
    escaped: Boolean(raw.escaped),
    totalVotes: clampInt(raw.totalVotes, 0, 99, 0),
    votesBySuspectId,
    topSuspectIds,
    topSuspectNames,
    accusations,
  };
}

export function sanitizePerchShake(raw: unknown): PerchShakePayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const targetPlayerId = sanitizeId(raw.targetPlayerId);
  const shakerPlayerId = sanitizeId(raw.shakerPlayerId);
  if (!id || !targetPlayerId || !shakerPlayerId) return null;
  const perchKind =
    typeof raw.perchKind === 'string' && VALID_PERCH_KINDS.has(raw.perchKind)
      ? (raw.perchKind as PerchKind)
      : undefined;
  return {
    id,
    targetPlayerId,
    shakerPlayerId,
    shakerName: sanitizeBroadcastText(raw.shakerName, 24) || 'Jogador',
    isBrace: Boolean(raw.isBrace),
    ...(perchKind ? { perchKind } : {}),
  };
}

export function sanitizePerchTumble(raw: unknown): PerchTumblePayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const fallenPlayerId = sanitizeId(raw.fallenPlayerId);
  const belowPlayerId = sanitizeId(raw.belowPlayerId);
  if (!id || !fallenPlayerId || !belowPlayerId) return null;
  return {
    id,
    fallenPlayerId,
    fallenName: sanitizeBroadcastText(raw.fallenName, 24) || 'Jogador',
    fallenBird: sanitizeBirdId(raw.fallenBird) ?? 'pombo',
    belowPlayerId,
    belowName: sanitizeBroadcastText(raw.belowName, 24) || 'Jogador',
    roundNumber: clampInt(raw.roundNumber, 1, 999, 1),
    newFallenBirds: clampInt(raw.newFallenBirds, 0, 999, 1),
    newBelowBirds: clampInt(raw.newBelowBirds, 0, 999, 0),
    transferredFromBelow: Boolean(raw.transferredFromBelow),
  };
}

export function sanitizePerchHold(raw: unknown): PerchHoldPayload | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeId(raw.id);
  const targetPlayerId = sanitizeId(raw.targetPlayerId);
  if (!id || !targetPlayerId) return null;
  return {
    id,
    targetPlayerId,
    targetName: sanitizeBroadcastText(raw.targetName, 24) || 'Jogador',
  };
}
