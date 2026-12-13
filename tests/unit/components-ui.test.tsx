import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OfflineBanner } from '../../src/components/ui/OfflineBanner';
import { AmbientBirdsLayer } from '../../src/components/ui/AmbientBirdsLayer';
import { CentralNest } from '../../src/components/game/CentralNest';
import { SpecialRoundAtmosphere } from '../../src/components/game/SpecialRoundAtmosphere';
import {
  RoundModifierBanner,
  SecretAuthorBadge,
  SuddenDeathBanner,
} from '../../src/components/game/RoundModifierBanner';
import { QuestionCard } from '../../src/components/game/QuestionCard';
import { LeaveRoomButton } from '../../src/components/ui/LeaveRoomButton';
import { HowToPlayButton } from '../../src/components/ui/HowToPlayModal';
import { FlightDiaryButton } from '../../src/components/ui/FlightDiaryModal';
import { TactileCard } from '../../src/components/ui/TactileCard';
import { AppErrorBoundary } from '../../src/components/ui/AppErrorBoundary';
import { BirdAvatar } from '../../src/components/birds/BirdAvatar';
import { AnimatedBirdSprite } from '../../src/components/ui/AnimatedBirdSprite';
import { PlayerSeat } from '../../src/components/game/PlayerSeat';
import { AnswerSlate } from '../../src/components/game/AnswerSlate';
import { FloatingReactions, ReactionBar } from '../../src/components/game/ReactionBar';
import { recordFinishedMatch } from '../../src/utils/playerStats';

HTMLElement.prototype.scrollIntoView = vi.fn();

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Componentes de UI e Jogo — cobertura completa de ramos e estados', () => {
  it('OfflineBanner reage a eventos offline e online', async () => {
    render(<OfflineBanner />);
    expect(screen.queryByText(/Sem internet/i)).not.toBeInTheDocument();

    fireEvent(window, new Event('offline'));
    expect(await screen.findByText(/Sem internet/i)).toBeInTheDocument();

    fireEvent(window, new Event('online'));
    await waitFor(() => {
      expect(screen.queryByText(/Sem internet/i)).not.toBeInTheDocument();
    });
  });

  it('CentralNest anima troca de contagem, singular/plural e modo ROUNDS', () => {
    const { rerender } = render(<CentralNest birdCount={1} />);
    expect(screen.getByText('pássaro no bando')).toBeInTheDocument();
    rerender(<CentralNest birdCount={5} />);
    expect(screen.getByText('pássaros no bando')).toBeInTheDocument();

    rerender(<CentralNest birdCount={50} mode="ROUNDS" roundNumber={2} totalRounds={8} />);
    expect(screen.getByText('Rodada')).toBeInTheDocument();
    expect(screen.getByText('de 8')).toBeInTheDocument();
    expect(screen.queryByText(/pássaros no bando/i)).not.toBeInTheDocument();

    rerender(<CentralNest birdCount={50} mode="ROUNDS" roundNumber={3} totalRounds={8} modifier="golden_nest" />);
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('SpecialRoundAtmosphere e AmbientBirdsLayer reagem a fast_wind, golden_nest e double_flock', () => {
    const { container, rerender } = render(
      <div>
        <AmbientBirdsLayer modifier="normal" />
        <SpecialRoundAtmosphere modifier="normal" />
      </div>
    );
    expect(container.querySelectorAll('.ambient-bird-track')).toHaveLength(6);
    expect(container.querySelectorAll('.bird-sprite-soar').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelectorAll('.bird-sprite-flutter').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelectorAll('.bird-sprite-glide').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelector('[data-atmosphere]')).toBeNull();

    rerender(
      <div>
        <AmbientBirdsLayer modifier="fast_wind" />
        <SpecialRoundAtmosphere modifier="fast_wind" />
      </div>
    );
    expect(container.querySelector('[data-atmosphere="fast_wind"]')).toBeInTheDocument();
    expect(container.querySelectorAll('.special-rain-drop').length).toBeGreaterThanOrEqual(24);
    expect(container.querySelectorAll('.ambient-bound-ltr-wind, .ambient-bound-rtl-wind')).toHaveLength(6);

    rerender(
      <div>
        <AmbientBirdsLayer modifier="golden_nest" />
        <SpecialRoundAtmosphere modifier="golden_nest" />
      </div>
    );
    expect(container.querySelector('[data-atmosphere="golden_nest"]')).toBeInTheDocument();
    expect(container.querySelectorAll('.special-gold-particle').length).toBeGreaterThanOrEqual(18);

    rerender(
      <div>
        <AmbientBirdsLayer modifier="double_flock" />
        <SpecialRoundAtmosphere modifier="double_flock" />
      </div>
    );
    expect(container.querySelector('[data-atmosphere="double_flock"]')).toBeInTheDocument();
    expect(container.querySelectorAll('.ambient-bird-track')).toHaveLength(11);
    expect(screen.getByText('2×')).toBeInTheDocument();
  });

  it('RoundModifierBanner, SuddenDeathBanner e SecretAuthorBadge cobrem todos os modificadores', () => {
    const { rerender } = render(<RoundModifierBanner modifier="normal" />);
    expect(screen.queryByText(/Ninho Dourado/i)).not.toBeInTheDocument();

    rerender(<RoundModifierBanner modifier="golden_nest" compact />);
    expect(screen.getByText(/Ninho Dourado/i)).toBeInTheDocument();

    rerender(<RoundModifierBanner modifier="fast_wind" />);
    expect(screen.getByText(/Vento Forte/i)).toBeInTheDocument();

    rerender(<RoundModifierBanner modifier="double_flock" />);
    expect(screen.getByText(/Bando Dobrado/i)).toBeInTheDocument();

    rerender(<RoundModifierBanner modifier="forbidden_word" forbiddenWord="Pizza" />);
    expect(screen.getByText('Pizza')).toBeInTheDocument();

    rerender(<SuddenDeathBanner compact />);
    expect(screen.getByText(/Voo de Desempate/i)).toBeInTheDocument();

    rerender(<SecretAuthorBadge authorName="Ana" revealed={false} />);
    expect(screen.getByText(/Pergunta secreta/i)).toBeInTheDocument();

    rerender(<SecretAuthorBadge authorName="Ana" revealed />);
    expect(screen.getByText('Pergunta enviada por Ana')).toBeInTheDocument();

    rerender(<SecretAuthorBadge authorName={null} />);
    expect(screen.queryByText(/Pergunta/i)).not.toBeInTheDocument();
  });

  it('QuestionCard, TactileCard, BirdAvatar e AnimatedBirdSprite cobrem variações visuais', () => {
    render(
      <div>
        <QuestionCard
          question="Qual comida todo mundo ama?"
          roundNumber={2}
          totalRounds={8}
          category="Brasilidades"
        />
        <TactileCard variant="highlight" size="sm">
          Card destaque
        </TactileCard>
        <TactileCard variant="muted" size="lg">
          Card suave
        </TactileCard>
        <BirdAvatar birdId="papagaio" size="xs" isHost isLeader birdCount={0} />
        <BirdAvatar birdId="corvo" size="lg" isLastPlace hasHotStreak streakCount={4} birdCount={5} />
        <AnimatedBirdSprite birdId="pavao" size={48} />
      </div>
    );

    expect(screen.getByText('Qual comida todo mundo ama?')).toBeInTheDocument();
    expect(screen.getByText('Card destaque')).toBeInTheDocument();
  });

  it('LeaveRoomButton cobre saída direta, cancelar modal, tecla Escape e erro ao sair', async () => {
    const onDirect = vi.fn().mockResolvedValue(undefined);
    render(
      <LeaveRoomButton onConfirmLeave={onDirect} requireConfirm={false} showLabelOnDesktop />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sair da sala' }));
    await waitFor(() => expect(onDirect).toHaveBeenCalledTimes(1));

    cleanup();
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error('Falha de rede')).mockResolvedValue(undefined);
    render(<LeaveRoomButton onConfirmLeave={onConfirm} requireConfirm />);

    // Abre modal e fecha com Escape
    fireEvent.click(screen.getByRole('button', { name: 'Sair da sala' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Abre modal e cancela
    fireEvent.click(screen.getByRole('button', { name: 'Sair da sala' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar' })[1]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Abre modal, confirma e trata erro
    fireEvent.click(screen.getByRole('button', { name: 'Sair da sala' }));
    fireEvent.click(screen.getByRole('button', { name: /^Sair$/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });

  it('HowToPlayButton e FlightDiaryButton cobrem Escape, estatísticas populadas e cancelar limpeza', async () => {
    recordFinishedMatch({
      roomId: 'r-diary',
      roomCode: 'ABCD',
      currentPlayer: {
        id: 'p1',
        room_id: 'r-diary',
        name: 'Ana',
        avatar_bird: 'papagaio',
        color: '#2E8B57',
        birds_count: 1,
        player_token: 'tok-1',
        is_connected: true,
        all_in_used: false,
        joined_at: '2026-01-01T00:00:00Z',
      },
      rank: 1,
      won: true,
      totalPlayers: 3,
      historyRounds: [],
      historyAnswers: [],
    });

    render(
      <div>
        <HowToPlayButton />
        <FlightDiaryButton />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Como jogar' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Diário de Voo' }));
    expect(screen.getByText('Últimas Partidas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Limpar histórico/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Não' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('PlayerSeat, AnswerSlate (Enter, timeUp) e ReactionBar/FloatingReactions cobrem ramos extras', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onKick = vi.fn();
    const onThrowTarget = vi.fn();
    const onSelectThrow = vi.fn();

    render(
      <div>
        <PlayerSeat
          player={{
            id: 'p2',
            name: 'Beto',
            birdId: 'coruja',
            birdCount: 3,
            isHost: false,
            isConnected: false,
          }}
          isOnline={false}
          isReady={false}
          isThrowTargetable
          onThrowTargetClick={onThrowTarget}
          onKick={onKick}
        />
        <AnswerSlate
          onSubmit={onSubmit}
          timeUp={false}
          canUseAllIn
          forbiddenWord="Chocolate"
        />
        <AnswerSlate onSubmit={onSubmit} timeUp />
        <ReactionBar
          onSendReaction={vi.fn()}
          currentBirdId="tucano"
          onSendBirdCall={vi.fn()}
          armedThrowItem="tomato"
          onSelectThrowItem={onSelectThrow}
        />
        <FloatingReactions
          reactions={[
            {
              id: 'fr1',
              key: 'genio',
              playerName: 'Ana',
              birdId: 'papagaio',
              xPercent: 40,
            },
          ]}
        />
      </div>
    );

    // Kick e arremesso no PlayerSeat
    fireEvent.click(screen.getByRole('button', { name: 'Remover Beto da sala' }));
    expect(onKick).toHaveBeenCalled();

    // Cancelar arremesso e desmarcar tomate na ReactionBar
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar arremesso' }));
    fireEvent.click(screen.getByTitle('Desmarcar Tomate'));
    expect(onSelectThrow).toHaveBeenCalledWith(null);

    // Submit via tecla Enter no AnswerSlate
    const input = screen.getByPlaceholderText('Escreva sua resposta aqui...');
    fireEvent.change(input, { target: { value: 'Morango' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Morango', false));

    // Estado timeUp
    expect(screen.getByText(/Tempo esgotado!/i)).toBeInTheDocument();
  });

  it('AppErrorBoundary captura erro de renderização e exibe tela amigável de recuperação', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const BrokenChild = () => {
      throw new Error('Falha simulada');
    };

    render(
      <AppErrorBoundary>
        <BrokenChild />
      </AppErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Um galho quebrou por aqui/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recarregar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ir ao início/i })).toBeInTheDocument();
    errSpy.mockRestore();
  });
});
