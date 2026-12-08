import { useCallback, useEffect, useRef } from 'react';
import { GAME_HEIGHT, GAME_WIDTH } from '../game/config.js';
import { playCoin, playCollision, playJump, playLevelUp, playSlide } from '../services/audioService.js';

export const GAME_ENGINE = new URLSearchParams(window.location.search).get('moteur') === '2d' ? '2d' : '3d';

// Both engines expose the same events and the same showPreview / startNewRun / pauseRun / resumeRun methods.
function bindGameEvents(events, optionsRef) {
  events.on('score-updated', (score) => optionsRef.current.onScore?.(score));
  events.on('coin-collected', () => playCoin());
  events.on('jump', () => playJump());
  events.on('slide', () => playSlide());
  events.on('level-up', (level) => {
    playLevelUp();
    optionsRef.current.onLevelUp?.(level);
  });
  events.on('game-over', (result) => {
    playCollision();
    optionsRef.current.onGameOver?.(result);
  });
  events.on('countdown', (value) => optionsRef.current.onCountdown?.(value));
  events.on('auto-pause', () => optionsRef.current.onAutoPause?.());
  // 3D only: the quality tier can step down on its own when the frame rate drops.
  events.on('quality-changed', (quality) => optionsRef.current.onQualityChange?.(quality));
}

export function useGame(containerRef, options = {}) {
  const gameRef = useRef(null);
  const sceneReadyRef = useRef(false);
  const pendingActionRef = useRef(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const getRunnerScene = useCallback(() => {
    if (!gameRef.current || !sceneReadyRef.current) return null;
    return GAME_ENGINE === '3d' ? gameRef.current : gameRef.current.scene.getScene('RunnerScene');
  }, []);

  const runPendingAction = useCallback((scene) => {
    sceneReadyRef.current = true;
    if (pendingActionRef.current === 'start') scene.startNewRun();
    else scene.showPreview();
    pendingActionRef.current = null;
  }, []);

  useEffect(() => {
    if (!containerRef.current || gameRef.current || GAME_ENGINE !== '3d') return undefined;
    const container = containerRef.current;
    let runner = null;
    let disposed = false;

    // ThreeRunner.create() waits for the CC0 textures (≈ 430 KB, cached by the service worker).
    import('../game3d/ThreeRunner.js')
      .then(({ default: ThreeRunner }) => (disposed ? null : ThreeRunner.create(container)))
      .then((created) => {
        if (!created) return;
        if (disposed) {
          created.destroy();
          return;
        }
        runner = created;
        gameRef.current = runner;
        bindGameEvents(runner.events, optionsRef);
        optionsRef.current.onQualityChange?.(runner.getQuality());
        runPendingAction(runner);
      });

    return () => {
      disposed = true;
      sceneReadyRef.current = false;
      gameRef.current = null;
      runner?.destroy();
    };
  }, [containerRef, runPendingAction]);

  useEffect(() => {
    if (!containerRef.current || gameRef.current || GAME_ENGINE !== '2d') return undefined;

    const container = containerRef.current;
    let game = null;
    let disposed = false;

    const createPhaserGame = (Phaser, RunnerScene, parent) => {
      const created = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        width: GAME_WIDTH,
        height: GAME_HEIGHT,
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        scene: [RunnerScene],
        render: { antialias: true, roundPixels: true },
        banner: false,
      });
      gameRef.current = created;

      created.events.once('ready', () => {
        if (gameRef.current !== created) return;
        const scene = created.scene.getScene('RunnerScene');
        bindGameEvents(scene.events, optionsRef);

        // Scene methods need the objects built in create(), which runs after the SVGs finish loading.
        scene.events.once(Phaser.Scenes.Events.CREATE, () => {
          if (gameRef.current !== created) return;
          runPendingAction(scene);
        });
      });
      return created;
    };

    // Phaser (~330 KB gzip) is only downloaded for the classic 2D version (?moteur=2d).
    Promise.all([import('phaser'), import('../game/RunnerScene.js')]).then(([phaser, scene]) => {
      if (!disposed) game = createPhaserGame(phaser.default, scene.default, container);
    });

    return () => {
      disposed = true;
      sceneReadyRef.current = false;
      gameRef.current = null;
      if (!game) return;
      game.destroy(true);
      // Phaser defers canvas removal to its next tick, which never comes if the game has not booted yet.
      game.canvas?.remove();
    };
  }, [containerRef, runPendingAction]);

  const startRun = useCallback(() => {
    const scene = getRunnerScene();
    if (scene) scene.startNewRun();
    else pendingActionRef.current = 'start';
  }, [getRunnerScene]);

  const showPreview = useCallback(() => {
    const scene = getRunnerScene();
    if (scene) scene.showPreview();
    else pendingActionRef.current = 'preview';
  }, [getRunnerScene]);

  const pause = useCallback(() => {
    getRunnerScene()?.pauseRun();
  }, [getRunnerScene]);

  const resume = useCallback(() => {
    getRunnerScene()?.resumeRun();
  }, [getRunnerScene]);

  const setQuality = useCallback(
    (choice) => {
      if (GAME_ENGINE === '3d') getRunnerScene()?.setQualityChoice(choice);
    },
    [getRunnerScene],
  );

  return {
    startRun,
    showPreview,
    pause,
    resume,
    setQuality,
  };
}
