import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  buildDisguisedAliasMap,
  canUseLastPlacePrank,
  computeNextRoundShameAccessories,
  drawNextImpostorPair,
  getRoomImpostorModeEnabled,
  getSeagullClicksNeeded,
  IMPOSTOR_QUESTION_PAIRS,
  pickImpostorPlayer,
  resolveImpostorVerdict,
  setRoomImpostorModeEnabled,
  shouldTriggerChoir,
  shouldTriggerDisguisedRound,
} from '../../src/utils/chaosEngine';
import { calculateRoundScores } from '../../src/utils/grouping';
import {
  sanitizeImpostorVerdict,
  sanitizeImpostorVote,
} from '../../src/utils/broadcastSanitizer';
import { BirdAvatar } from '../../src/components/birds/BirdAvatar';
import { ChaosOverlay } from '../../src/components/game/ChaosOverlay';
import { SpecialPhasePopup } from '../../src/components/game/SpecialPhasePopup';
import {
  BIRD_CALL_LABELS,
  playChoirFanfare,
  playCleanseSparkle,
  playDisguiseReveal,
  playPrankFlip,
  playSeagullSquawk,
} from '../../src/utils/sound';
import type { Answer, Player } from '../../src/types/game';

function mkPlayer(id: string, name: string, birds: number): Player {
  return {
    id,
    room_id: 'r1',
    player_token: `tok-${id}`,
    name,
    avatar_bird: 'pinguim',
    color: '#fff',
    birds_count: birds,
    is_connected: true,
    joined_at: '2026-01-01T00:00:00Z',
  };
}

describe('chaosEngine — Caos, memes, Gaivota, Coro, Disfarce e Ave Impostora', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('mantém todos os rótulos de canto em português natural e toca os novos sons de caos', () => {
    expect(BIRD_CALL_LABELS.patinho).toBe('Quá-quá!');
    expect(BIRD_CALL_LABELS.pinguim).toBe('Guá-guá!');
    expect(BIRD_CALL_LABELS.flamingo).toBe('Gón-gón!');
    expect(BIRD_CALL_LABELS['beija-flor']).toBe('Zumm-piu!');

    expect(() => playSeagullSquawk()).not.toThrow();
    expect(() => playChoirFanfare()).not.toThrow();
    expect(() => playDisguiseReveal()).not.toThrow();
    expect(() => playPrankFlip()).not.toThrow();
    expect(() => playCleanseSparkle()).not.toThrow();
  });

  it('calcula Gaivota, Coro, Susto do Último Lugar e Acessórios da Vergonha', () => {
    expect(getSeagullClicksNeeded(1)).toBe(2);
    expect(getSeagullClicksNeeded(5)).toBe(3);

    expect(shouldTriggerChoir(['p1', 'p2', 'p3'], 4)).toBe(true);
    expect(shouldTriggerChoir(['p1', 'p1', 'p2'], 4)).toBe(false);
    expect(shouldTriggerChoir(['p1', 'p2', 'p1'], 2)).toBe(true);

    const players = [mkPlayer('p1', 'Ana', 0), mkPlayer('p2', 'Beto', 1), mkPlayer('p3', 'Caio', 3)];
    expect(canUseLastPlacePrank(players, 'p3', false)).toEqual({ eligible: true, leader: players[0] });
    expect(
      canUseLastPlacePrank(players, 'p3', false, {
        mode: 'POOL',
        birdsPool: 11,
        currentRound: 2,
        totalRounds: 10,
      }).eligible
    ).toBe(false);
    expect(
      canUseLastPlacePrank(players, 'p3', false, {
        mode: 'POOL',
        birdsPool: 10,
        currentRound: 4,
        totalRounds: 10,
      })
    ).toEqual({ eligible: true, leader: players[0] });
    expect(
      canUseLastPlacePrank(players, 'p3', false, {
        mode: 'ROUNDS',
        birdsPool: 50,
        currentRound: 5,
        totalRounds: 10,
      }).eligible
    ).toBe(false);
    expect(
      canUseLastPlacePrank(players, 'p3', false, {
        mode: 'ROUNDS',
        birdsPool: 50,
        currentRound: 8,
        totalRounds: 10,
      }).eligible
    ).toBe(true);
    expect(canUseLastPlacePrank(players, 'p3', true).eligible).toBe(false);
    expect(canUseLastPlacePrank(players, 'p1', false).eligible).toBe(false);

    const answers: Answer[] = [
      { id: 'a1', round_id: 'rd1', player_id: 'p1', raw_text: '', group_id: '__TIMEOUT__', birds_received: 2, submitted_at: '' },
      { id: 'a2', round_id: 'rd1', player_id: 'p2', raw_text: 'Café', group_id: 'g2', birds_received: 3, is_all_in: true, submitted_at: '' },
      { id: 'a3', round_id: 'rd1', player_id: 'p3', raw_text: 'Praia', group_id: 'g1', birds_received: 0, submitted_at: '' },
    ];
    const shame = computeNextRoundShameAccessories(answers, players, ['p3']);
    expect(shame).toEqual({
      p1: 'sleep_cap',
      p2: 'clown_nose',
      p3: 'dizzy_stars',
    });

    // Regressão F4: jogador sem linha ainda no estado local recebe sleep_cap quando houve atividade; entrada tardia (__LATE_JOIN__) nunca recebe
    const latePlayers = [...players, mkPlayer('p4', 'Duda', 1)];
    const shameWithMissingAndLate = computeNextRoundShameAccessories(
      [
        answers[1],
        answers[2],
        { id: 'a4', round_id: 'rd1', player_id: 'p4', raw_text: '__LATE_JOIN__', group_id: '__LATE_JOIN__', birds_received: 0, submitted_at: '' },
      ],
      latePlayers,
      []
    );
    expect(shameWithMissingAndLate).toEqual({
      p1: 'sleep_cap',
      p2: 'clown_nose',
    });
    expect(computeNextRoundShameAccessories([], players, [])).toEqual({});
  });

  it('cobre Bando Disfarçado e Ave Impostora sem repetir pares até zerar o baralho', () => {
    const players = [mkPlayer('p1', 'Ana', 0), mkPlayer('p2', 'Beto', 1), mkPlayer('p3', 'Caio', 2)];
    expect(shouldTriggerDisguisedRound(true, 1, 'normal', () => 0)).toBe(false);
    expect(shouldTriggerDisguisedRound(true, 2, 'normal', () => 0.1)).toBe(true);
    expect(shouldTriggerDisguisedRound(true, 2, 'fast_wind', () => 0.1)).toBe(false);

    const aliases = buildDisguisedAliasMap(players, 2);
    expect(Object.values(aliases).sort()).toEqual(['Ave Suspeita #1', 'Ave Suspeita #2', 'Ave Suspeita #3']);

    expect(getRoomImpostorModeEnabled('ABCD')).toBe(false);
    setRoomImpostorModeEnabled('ABCD', true);
    expect(getRoomImpostorModeEnabled('ABCD')).toBe(true);

    const drawnIds = new Set<number>();
    for (let i = 0; i < IMPOSTOR_QUESTION_PAIRS.length; i++) {
      drawnIds.add(drawNextImpostorPair().id);
    }
    expect(drawnIds.size).toBe(IMPOSTOR_QUESTION_PAIRS.length);

    expect(pickImpostorPlayer(players.slice(0, 2))).toBeNull();
    expect(pickImpostorPlayer(players, 'p1')?.id).toBeTruthy();
  });

  it('renderiza overlays de meme no BirdAvatar e eventos vivos no ChaosOverlay', () => {
    const onClickSeagull = vi.fn();
    render(
      <div>
        <BirdAvatar birdId="pinguim" tomatoSplattered shameAccessory="sleep_cap" />
        <BirdAvatar birdId="patinho" flowerCleansed shameAccessory="clown_nose" />
        <BirdAvatar birdId="tucano" shameAccessory="dizzy_stars" disguised />
        <ChaosOverlay
          seagullEvent={{
            id: 'sg1',
            leaderId: 'p1',
            leaderName: 'Ana',
            clicks: 1,
            clicksNeeded: 3,
            durationMs: 5000,
          }}
          seagullOutcome={{
            id: 'so1',
            seagullId: 'sg0',
            scaredOff: true,
            leaderId: 'p1',
            leaderName: 'Ana',
          }}
          onClickSeagull={onClickSeagull}
          choirBurst={{ id: 'ch1', singerCount: 3 }}
        />
      </div>
    );

    expect(screen.getByLabelText('Manchado de molho de tomate')).toBeInTheDocument();
    expect(screen.getByLabelText('Nariz de palhaço')).toBeInTheDocument();
    const disguisedImg = screen.getByLabelText('Ave disfarçada');
    expect(disguisedImg).toBeInTheDocument();
    expect(disguisedImg).toHaveAttribute('src', '/art/spy-bird.webp');
    expect(screen.getByText(/Coro do Bando!/i)).toBeInTheDocument();
    expect(screen.getByText(/Gaivota Ladrã espantada/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Espantar Gaivota Ladrã'));
    expect(onClickSeagull).toHaveBeenCalledTimes(1);
  });

  it('SpecialPhasePopup explica fases especiais (Ave Impostora, Bando Disfarçado e Bico Calado) e fecha ao clicar', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <SpecialPhasePopup phase={{ key: 'r1:impostor', kind: 'impostor' }} onClose={onClose} />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Há uma Ave Impostora na mesa!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Entendi, bora!/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <SpecialPhasePopup
        phase={{ key: 'r2:forbidden_word', kind: 'forbidden_word', forbiddenWord: 'Calabresa' }}
        onClose={onClose}
      />
    );
    expect(screen.getByText(/Bico Calado!/i)).toBeInTheDocument();
    expect(screen.getByText(/Proibida: Calabresa/i)).toBeInTheDocument();
    expect(document.querySelector('img[src="/art/phase-forbidden-word.webp"]')).toBeTruthy();

    rerender(
      <SpecialPhasePopup phase={{ key: 'r3:disguised', kind: 'disguised' }} onClose={onClose} />
    );
    expect(screen.getByText(/Bando Disfarçado!/i)).toBeInTheDocument();
    expect(document.querySelector('img[src="/art/spy-bird.webp"]')).toBeTruthy();

    rerender(
      <SpecialPhasePopup
        phase={{ key: 'r4:golden_nest', kind: 'golden_nest' }}
        onClose={onClose}
      />
    );
    expect(document.querySelector('img[src="/art/phase-golden-nest.webp"]')).toBeTruthy();

    rerender(
      <SpecialPhasePopup
        phase={{ key: 'r5:fast_wind', kind: 'fast_wind' }}
        onClose={onClose}
      />
    );
    expect(document.querySelector('img[src="/art/phase-fast-wind.webp"]')).toBeTruthy();

    rerender(
      <SpecialPhasePopup
        phase={{ key: 'r6:double_flock', kind: 'double_flock' }}
        onClose={onClose}
      />
    );
    expect(document.querySelector('img[src="/art/phase-double-flock.webp"]')).toBeTruthy();

    rerender(
      <SpecialPhasePopup
        phase={{ key: 'r7:secret_hat', kind: 'secret_hat', secondaryModifier: 'fast_wind' }}
        onClose={onClose}
      />
    );
    expect(screen.getByText(/Pergunta da Cartola Secreta!/i)).toBeInTheDocument();
    expect(screen.getByText(/Também ativo: Vento Forte/i)).toBeInTheDocument();
    expect(document.querySelector('img[src="/art/icon-hat.webp"]')).toBeTruthy();

    rerender(
      <SpecialPhasePopup
        phase={{ key: 'r8:sudden_death', kind: 'sudden_death' }}
        onClose={onClose}
      />
    );
    expect(document.querySelector('img[src="/art/badge-crown.webp"]')).toBeTruthy();
  });

  it('resolveImpostorVerdict e calculateRoundScores aplicam captura (+1), escape (-1 sem isolado), empate e sanitização', () => {
    const players = [
      mkPlayer('p1', 'Ana', 3),
      mkPlayer('p2', 'Bia', 3),
      mkPlayer('p3', 'Caio', 3),
      mkPlayer('p4', 'Dani', 3),
    ];
    const roundMeta = {
      roundNumber: 2,
      impostorPlayerId: 'p3',
      impostorName: 'Caio',
      impostorQuestionText: 'Algo que você evita comer.',
      majorityQuestionText: 'Algo que você come no café da manhã.',
    };
    const answers: Answer[] = [
      { id: 'a1', round_id: 'r2', player_id: 'p1', raw_text: 'Pão', group_id: 'g1', birds_received: 0, submitted_at: '2026-01-01T00:00:01Z' },
      { id: 'a2', round_id: 'r2', player_id: 'p2', raw_text: 'Pão', group_id: 'g1', birds_received: 0, submitted_at: '2026-01-01T00:00:02Z' },
      { id: 'a4', round_id: 'r2', player_id: 'p4', raw_text: 'Pão', group_id: 'g1', birds_received: 0, submitted_at: '2026-01-01T00:00:03Z' },
      // Impostor isolado (SOLITARY)
      { id: 'a3', round_id: 'r2', player_id: 'p3', raw_text: 'Jiló', group_id: 'g2', birds_received: 0, submitted_at: '2026-01-01T00:00:04Z' },
    ];

    // Caso 1: Impostor descoberto (mais votado isolado) -> +2 solitário +1 captura = +3
    const caughtVerdict = resolveImpostorVerdict(
      roundMeta,
      {
        p1: { roundNumber: 2, voterId: 'p1', voterName: 'Ana', suspectId: 'p3', accusation: 'Quem come jiló no café?!' },
        p2: { roundNumber: 2, voterId: 'p2', voterName: 'Bia', suspectId: 'p3' },
        p3: { roundNumber: 2, voterId: 'p3', voterName: 'Caio', suspectId: 'p1', accusation: 'Confia, é a Ana' },
        p4: { roundNumber: 2, voterId: 'p4', voterName: 'Dani', suspectId: 'p4' }, // auto-voto ignorado
      },
      players
    );
    expect(caughtVerdict.caught).toBe(true);
    expect(caughtVerdict.escaped).toBe(false);
    expect(caughtVerdict.totalVotes).toBe(3);
    expect(caughtVerdict.accusations).toHaveLength(2);

    const caughtScores = calculateRoundScores(players, answers, 'normal', {
      impostorPlayerId: 'p3',
      caught: true,
      votesCast: caughtVerdict.totalVotes,
    });
    expect(caughtScores.scoresByPlayerId.p3.birdsReceived).toBe(3);
    expect(caughtScores.scoresByPlayerId.p3.nextBirdsCount).toBe(6);

    // Caso 2: Empate no topo -> Impostor escapa! Sem penalidade de isolado (+2->0) e ganha -1 pássaro
    const tiedVerdict = resolveImpostorVerdict(
      roundMeta,
      {
        p1: { roundNumber: 2, voterId: 'p1', voterName: 'Ana', suspectId: 'p3' },
        p2: { roundNumber: 2, voterId: 'p2', voterName: 'Bia', suspectId: 'p1' },
      },
      players
    );
    expect(tiedVerdict.caught).toBe(false);
    expect(tiedVerdict.escaped).toBe(true);

    const escapedScores = calculateRoundScores(players, answers, 'normal', {
      impostorPlayerId: 'p3',
      caught: false,
      votesCast: tiedVerdict.totalVotes,
    });
    expect(escapedScores.scoresByPlayerId.p3.birdsReceived).toBe(-1);
    expect(escapedScores.scoresByPlayerId.p3.nextBirdsCount).toBe(2);

    // Caso 3: Sem nenhum voto -> pontuação normal dos galhos (+2 solitário)
    const noVoteVerdict = resolveImpostorVerdict(roundMeta, {}, players);
    expect(noVoteVerdict.caught).toBe(false);
    expect(noVoteVerdict.escaped).toBe(false);
    const noVoteScores = calculateRoundScores(players, answers, 'normal', {
      impostorPlayerId: 'p3',
      caught: false,
      votesCast: 0,
    });
    expect(noVoteScores.scoresByPlayerId.p3.birdsReceived).toBe(2);

    // Sanitizers de rede
    expect(sanitizeImpostorVote({ roundNumber: 2, voterId: 'p1', suspectId: 'p1' })).toBeNull();
    const cleanVote = sanitizeImpostorVote({
      roundNumber: 2,
      voterId: 'p1',
      voterName: 'Ana',
      suspectId: 'p3',
      accusation: '  Suspeito demais! \u0007 ',
    });
    expect(cleanVote?.accusation).toBe('Suspeito demais!');
    const cleanVerdict = sanitizeImpostorVerdict(caughtVerdict);
    expect(cleanVerdict?.caught).toBe(true);
    expect(cleanVerdict?.accusations[0]?.text).toBe('Quem come jiló no café?!');
  });
});
