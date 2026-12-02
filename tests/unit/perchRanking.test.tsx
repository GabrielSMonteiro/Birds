import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  canTriggerPerchTumble,
  computeFallChance,
  computeRequiredShakers,
  getPerchCooldownRemaining,
  getPerchStyleForBird,
  getPerchTargetBelow,
  getRequiredShakeEnergy,
  getRoomPerchShakeEnabled,
  getSavedPreferredPerchShake,
  setRoomPerchShakeEnabled,
  sortPlayersForPerchRanking,
} from '../../src/utils/perchRanking';
import { PerchRankingPanel } from '../../src/components/game/PerchRankingPanel';
import { BIRD_LIST } from '../../src/components/birds/BirdAvatar';
import type { Player } from '../../src/types/game';

const mkPlayer = (
  id: string,
  name: string,
  bird: Player['avatar_bird'],
  birdsCount: number,
  joinedAt = '2026-01-01T00:00:00Z'
): Player => ({
  id,
  room_id: 'r1',
  name,
  avatar_bird: bird,
  color: '#4A8FE7',
  birds_count: birdsCount,
  player_token: `tok-${id}`,
  is_connected: true,
  all_in_used: false,
  joined_at: joinedAt,
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('perchRanking.ts — Poleiros temáticos, regra 80%, defesa e cooldown', () => {
  it('mapeia todas as 16 espécies para seus poleiros temáticos corretos', () => {
    for (const b of BIRD_LIST) {
      const style = getPerchStyleForBird(b.id);
      expect(style.label.length).toBeGreaterThan(0);
      expect(style.fallPhrase.length).toBeGreaterThan(0);
    }
    expect(getPerchStyleForBird('pinguim').kind).toBe('ice');
    expect(getPerchStyleForBird('patinho').kind).toBe('lilypad');
    expect(getPerchStyleForBird('galo').kind).toBe('fence');
    expect(getPerchStyleForBird('beija-flor').kind).toBe('flower');
    expect(getPerchStyleForBird('pombo').kind).toBe('ledge');
    expect(getPerchStyleForBird('papagaio').kind).toBe('branch');
  });

  it('calcula 80% dos outros jogadores, cooldown de 3 rodadas e chance de queda com defesa', () => {
    expect(computeRequiredShakers(2)).toBeNull();
    expect(computeRequiredShakers(3)).toBe(2);
    expect(computeRequiredShakers(5)).toBe(4);
    expect(computeRequiredShakers(6)).toBe(4);
    expect(computeRequiredShakers(10)).toBe(8);

    expect(getPerchCooldownRemaining(1, null)).toBe(0);
    expect(getPerchCooldownRemaining(2, 2)).toBe(3);
    expect(getPerchCooldownRemaining(4, 2)).toBe(1);
    expect(getPerchCooldownRemaining(5, 2)).toBe(0);

    expect(
      canTriggerPerchTumble({
        enabled: true,
        totalPlayers: 4,
        currentRoundNumber: 5,
        lastTumbleRound: 2,
        targetIndex: 0,
      })
    ).toBe(true);
    // Último colocado não cai
    expect(
      canTriggerPerchTumble({
        enabled: true,
        totalPlayers: 4,
        currentRoundNumber: 5,
        lastTumbleRound: null,
        targetIndex: 3,
      })
    ).toBe(false);
    // Em cooldown ou desabilitado
    expect(
      canTriggerPerchTumble({
        enabled: false,
        totalPlayers: 4,
        currentRoundNumber: 5,
        lastTumbleRound: null,
        targetIndex: 0,
      })
    ).toBe(false);
    expect(
      canTriggerPerchTumble({
        enabled: true,
        totalPlayers: 4,
        currentRoundNumber: 3,
        lastTumbleRound: 2,
        targetIndex: 0,
      })
    ).toBe(false);

    const minEnergy = getRequiredShakeEnergy(2);
    expect(computeFallChance({ shakeEnergy: minEnergy - 1, requiredShakers: 2, braceCount: 0 })).toBe(0);
    const noBrace = computeFallChance({ shakeEnergy: minEnergy, requiredShakers: 2, braceCount: 0 });
    const withBrace = computeFallChance({ shakeEnergy: minEnergy, requiredShakers: 2, braceCount: 2 });
    expect(noBrace).toBeGreaterThan(withBrace);
    expect(withBrace).toBeGreaterThanOrEqual(0.16);
  });

  it('ordena ranking, encontra jogador abaixo e persiste preferência ON/OFF por sala', () => {
    const p1 = mkPlayer('p1', 'Ana', 'pinguim', 0, '2026-01-01T00:00:01Z');
    const p2 = mkPlayer('p2', 'Beto', 'patinho', 2, '2026-01-01T00:00:02Z');
    const p3 = mkPlayer('p3', 'Caio', 'galo', 2, '2026-01-01T00:00:03Z');
    const ranked = sortPlayersForPerchRanking([p3, p2, p1]);
    expect(ranked.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    expect(getPerchTargetBelow(ranked, 'p1')?.id).toBe('p2');
    expect(getPerchTargetBelow(ranked, 'p3')).toBeNull();

    expect(getSavedPreferredPerchShake()).toBe(true);
    expect(getRoomPerchShakeEnabled('K7X2')).toBe(true);
    setRoomPerchShakeEnabled('k7x2', false);
    expect(getRoomPerchShakeEnabled('K7X2')).toBe(false);
    expect(getSavedPreferredPerchShake()).toBe(false);
  });

  it('PerchRankingPanel renderiza os 6 poleiros temáticos, sacudida, Segurar!, tombo e recolher no mobile', () => {
    const onShake = vi.fn();
    const players = [
      mkPlayer('p1', 'Ana', 'pinguim', 0),
      mkPlayer('p2', 'Beto', 'patinho', 1),
      mkPlayer('p3', 'Caio', 'galo', 2),
      mkPlayer('p4', 'Duda', 'beija-flor', 3),
      mkPlayer('p5', 'Eva', 'pombo', 4),
      mkPlayer('p6', 'Fred', 'papagaio', 5),
    ];

    const { rerender } = render(
      <PerchRankingPanel
        players={players}
        currentPlayerId="p1"
        hostToken="tok-p1"
        currentRoundNumber={2}
        enabled
        lastTumbleRound={null}
        perchActivity={{
          p1: { shakerIds: ['p2', 'p3', 'p4'], shakeEnergy: 7, braceCount: 1, lastTick: 1, lastIsBrace: false },
        }}
        recentTumble={null}
        recentHold={null}
        onShakePerch={onShake}
        variant="sidebar"
      />
    );

    expect(screen.getByText('Poleiros')).toBeInTheDocument();
    expect(screen.getByText('Segurar!')).toBeInTheDocument();

    // Ana clica no próprio cubo de gelo para se segurar
    fireEvent.click(screen.getByTitle(/se segurar no cubo de gelo/i));
    expect(onShake).toHaveBeenCalledWith('p1', 'ice');

    // Ana sacode a vitória-régia do Beto
    fireEvent.click(screen.getByTitle(/Sacudir vitória-régia de Beto/i));
    expect(onShake).toHaveBeenCalledWith('p2', 'lilypad');

    // Estado de tombo + modo strip recolhível
    rerender(
      <PerchRankingPanel
        players={players}
        currentPlayerId="p2"
        hostToken="tok-p1"
        currentRoundNumber={2}
        enabled
        lastTumbleRound={2}
        perchActivity={{}}
        recentTumble={{
          id: 't1',
          fallenPlayerId: 'p1',
          fallenName: 'Ana',
          fallenBird: 'pinguim',
          belowPlayerId: 'p2',
          belowName: 'Beto',
          roundNumber: 2,
          newFallenBirds: 1,
          newBelowBirds: 0,
          transferredFromBelow: true,
        }}
        recentHold={null}
        onShakePerch={onShake}
        variant="strip"
      />
    );
    expect(screen.getByText('Poleiros do Bando')).toBeInTheDocument();
    expect(screen.getByText(/Ana escorregou do gelo!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Recolher poleiros'));
    expect(screen.getByLabelText('Expandir poleiros')).toBeInTheDocument();
  });
});
