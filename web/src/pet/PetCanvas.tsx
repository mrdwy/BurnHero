import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type { PetAction } from './types';

const BASE_W = 358;
const BASE_H = 248;

const ROOM_ITEMS = [
  { file: 'window-cream.png', x: 192, y: 32, width: 54, height: 84, depth: 1 },
  { file: 'poster-plant.png', x: 264, y: 62, width: 32, height: 73, depth: 1 },
  { file: 'poster-stripes.png', x: 128, y: 36, width: 36, height: 55, depth: 1 },
  { file: 'shelf-wood.png', x: 50, y: 62, width: 82, height: 105, depth: 2 },
  { file: 'plant-small.png', x: 82, y: 46, width: 23, height: 29, depth: 3 },
  { file: 'plant-tall.png', x: 184, y: 52, width: 40, height: 96, depth: 3 },
  { file: 'cat-tree-cream.png', x: 238, y: 76, width: 58, height: 100, depth: 4 },
  { file: 'bed-blue.png', x: 62, y: 138, width: 88, height: 66, depth: 4 },
  { file: 'bowl-water-blue.png', x: 236, y: 154, width: 34, height: 29, depth: 5 },
  { file: 'bowl-food-blue.png', x: 208, y: 172, width: 34, height: 29, depth: 5 },
  { file: 'yarn-blue.png', x: 176, y: 196, width: 20, height: 18, depth: 6 },
] as const;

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
    this.load.image('cozy-room', '/assets/cozy/room/room-bg.png');
    for (const item of ROOM_ITEMS) {
      this.load.image(item.file, `/assets/cozy/room/${item.file}`);
    }
    this.load.spritesheet('pochi', '/assets/cozy/pet/pochi-sheet.png', {
      frameWidth: 64,
      frameHeight: 64,
      endFrame: 13,
    });
  }

  create() {
    this.cameras.main.roundPixels = true;

    this.add.image(0, 0, 'cozy-room').setOrigin(0, 0).setDepth(0);
    for (const item of ROOM_ITEMS) {
      this.add.image(item.x, item.y, item.file)
        .setOrigin(0, 0)
        .setDisplaySize(item.width, item.height)
        .setDepth(item.depth);
    }

    const animDefs: {
      key: PetAction;
      start: number;
      end: number;
      frameRate: number;
    }[] = [
      { key: 'idle', start: 0, end: 1, frameRate: 2 },
      { key: 'eat', start: 2, end: 3, frameRate: 4 },
      { key: 'sleep', start: 4, end: 7, frameRate: 3 },
      { key: 'happy', start: 8, end: 9, frameRate: 4 },
      { key: 'miss', start: 10, end: 13, frameRate: 4 },
    ];

    for (const def of animDefs) {
      if (!this.anims.exists(def.key)) {
        this.anims.create({
          key: def.key,
          frames: this.anims.generateFrameNumbers('pochi', { start: def.start, end: def.end }),
          frameRate: def.frameRate,
          repeat: -1,
        });
      }
    }

    this.cat = this.add.sprite(148, 128, 'pochi', 0);
    this.cat.setOrigin(0, 0);
    this.cat.setScale(1);
    this.cat.setDepth(7);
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

    const computeZoom = () => Math.max(1, Math.floor(Math.min(
      (el.clientWidth || BASE_W) / BASE_W,
      (el.parentElement?.clientHeight || BASE_H) / BASE_H,
    )));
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
      transparent: true,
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
      const zoom = computeZoom();
      if (game.scale && game.scale.zoom !== zoom) {
        game.scale.setZoom(zoom);
      }
      if (game.canvas) {
        game.canvas.style.imageRendering = 'pixelated';
        game.canvas.style.display = 'block';
        game.canvas.style.width = `${BASE_W * zoom}px`;
        game.canvas.style.height = `${BASE_H * zoom}px`;
        game.canvas.style.flexShrink = '0';
        game.canvas.style.maxWidth = 'none';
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
