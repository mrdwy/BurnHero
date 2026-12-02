import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type { PetAction } from './types';

const BASE_W = 160;
const BASE_H = 104;

declare global {
  interface Window {
    __game?: Phaser.Game;
  }
}

class PetNestScene extends Phaser.Scene {
  private cat?: Phaser.GameObjects.Sprite;
  private currentAction: PetAction;
  private motionEnabled: boolean;
  private onTap?: () => void;

  constructor(opts: { action: PetAction; motion: boolean; onTap?: () => void }) {
    super({ key: 'PetNestScene' });
    this.currentAction = opts.action;
    this.motionEnabled = opts.motion;
    this.onTap = opts.onTap;
  }

  preload() {
    this.load.image('nest-bg', '/assets/pet-nest-bg.png');
    this.load.spritesheet('pet-cat', '/assets/pet-cat.png', {
      frameWidth: 32,
      frameHeight: 32,
    });
  }

  create() {
    this.cameras.main.roundPixels = true;

    this.add.image(0, 0, 'nest-bg').setOrigin(0, 0);

    const animDefs: { key: PetAction; start: number; end: number; frameRate: number }[] = [
      { key: 'idle', start: 0, end: 3, frameRate: 3 },
      { key: 'eat', start: 4, end: 7, frameRate: 5 },
      { key: 'sleep', start: 8, end: 11, frameRate: 2 },
      { key: 'happy', start: 12, end: 15, frameRate: 6 },
      { key: 'miss', start: 16, end: 17, frameRate: 2 },
    ];

    for (const def of animDefs) {
      if (!this.anims.exists(def.key)) {
        this.anims.create({
          key: def.key,
          frames: this.anims.generateFrameNumbers('pet-cat', { start: def.start, end: def.end }),
          frameRate: def.frameRate,
          repeat: -1,
        });
      }
    }

    // 整数坐标 + 整数倍缩放 (32x32 * 2 = 64x64)，落在垫子中心
    this.cat = this.add.sprite(80, 84, 'pet-cat', 0);
    this.cat.setOrigin(0.5, 1);
    this.cat.setScale(2);
    this.cat.setInteractive({ useHandCursor: true });
    this.cat.on('pointerdown', () => {
      this.onTap?.();
    });

    this.applyState(this.currentAction, this.motionEnabled);
  }

  applyState(action: PetAction, motion: boolean) {
    this.currentAction = action;
    this.motionEnabled = motion;
    if (!this.cat || !this.cat.anims) return;

    this.cat.play(action, true);
    if (!motion) {
      this.cat.anims.pause(this.cat.anims.currentAnim?.frames[0]);
    } else if (this.cat.anims.isPaused) {
      this.cat.anims.resume();
    }
  }
}

export interface PetCanvasProps {
  action: PetAction;
  motion?: boolean;
  onTap?: () => void;
}

export function PetCanvas({ action, motion = true, onTap }: PetCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PetNestScene | null>(null);
  const actionRef = useRef<PetAction>(action);
  const motionRef = useRef<boolean>(motion);
  const onTapRef = useRef<(() => void) | undefined>(onTap);

  actionRef.current = action;
  motionRef.current = motion;
  onTapRef.current = onTap;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const computeZoom = () => Math.max(1, Math.floor((el.clientWidth || 320) / BASE_W));
    const initialZoom = computeZoom();

    const scene = new PetNestScene({
      action: actionRef.current,
      motion: motionRef.current,
      onTap: () => onTapRef.current?.(),
    });
    sceneRef.current = scene;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: el,
      width: BASE_W,
      height: BASE_H,
      backgroundColor: '#1B1F3B',
      pixelArt: true,
      roundPixels: true,
      render: {
        pixelArt: true,
        roundPixels: true,
        antialias: false,
        antialiasGL: false,
      },
      scale: {
        mode: Phaser.Scale.NONE,
        zoom: initialZoom,
        autoCenter: Phaser.Scale.NO_CENTER,
      },
      fps: {
        target: 60,
      },
      scene,
    };

    const game = new Phaser.Game(config);
    window.__game = game;

    const applyZoom = () => {
      const z = computeZoom();
      if (game.scale && game.scale.zoom !== z) {
        game.scale.setZoom(z);
      }
      if (game.canvas) {
        game.canvas.style.imageRendering = 'pixelated';
        game.canvas.style.display = 'block';
        game.canvas.style.width = `${BASE_W * z}px`;
        game.canvas.style.height = `${BASE_H * z}px`;
      }
    };
    game.events.once(Phaser.Core.Events.READY, applyZoom);
    applyZoom();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(applyZoom);
      ro.observe(el);
    }

    return () => {
      ro?.disconnect();
      sceneRef.current = null;
      if (window.__game === game) {
        window.__game = undefined;
      }
      game.destroy(true);
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.applyState(action, motion);
  }, [action, motion]);

  return (
    <div
      ref={hostRef}
      data-testid="pet-phaser-stage"
      data-pet-action={action}
      className="pet-stage-canvas"
      aria-label="宠物小窝像素舞台"
    />
  );
}
