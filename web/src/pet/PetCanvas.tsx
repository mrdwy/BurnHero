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
    // LICENSE: ToffeeCraft free = personal use only, buy paid before release
    this.load.spritesheet('pet-cat-toffee-animal', '/assets/pet-cat-toffee-animal.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
    // LICENSE: ToffeeCraft free = personal use only, buy paid before release
    this.load.spritesheet('pet-cat-toffee-retro', '/assets/pet-cat-toffee-retro.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
    // LICENSE: Luiz Melo Pet Cats Pack = CC0 1.0 (commercial use allowed)
    this.load.spritesheet('pet-cat-luizmelo-eat', '/assets/pet-cat-luizmelo-eat.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
  }

  create() {
    this.cameras.main.roundPixels = true;

    this.add.image(0, 0, 'nest-bg').setOrigin(0, 0);

    const animDefs: {
      key: PetAction;
      texture: string;
      frames: number[];
      frameRate: number;
    }[] = [
      { key: 'idle', texture: 'pet-cat-toffee-animal', frames: [0, 0, 12, 12], frameRate: 3 },
      { key: 'eat', texture: 'pet-cat-luizmelo-eat', frames: [0, 1, 2, 3, 4], frameRate: 5 },
      { key: 'sleep', texture: 'pet-cat-toffee-retro', frames: [0, 1, 2, 3], frameRate: 2 },
      {
        key: 'happy',
        texture: 'pet-cat-toffee-animal',
        frames: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        frameRate: 10,
      },
      { key: 'miss', texture: 'pet-cat-toffee-retro', frames: [4, 5, 6, 7], frameRate: 3 },
    ];

    for (const def of animDefs) {
      if (!this.anims.exists(def.key)) {
        this.anims.create({
          key: def.key,
          frames: this.anims.generateFrameNumbers(def.texture, { frames: def.frames }),
          frameRate: def.frameRate,
          repeat: -1,
        });
      }
    }

    // 整数坐标 + 64x64 精灵原尺寸整数倍渲染（画布由 scale.zoom 统一做整数倍缩放），落在垫子中心
    this.cat = this.add.sprite(80, 86, 'pet-cat-toffee-animal', 0);
    this.cat.setOrigin(0.5, 1);
    this.cat.setScale(1);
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
