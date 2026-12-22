import Phaser from 'phaser';
import { engineEvents } from '../core/eventBus';
import { registerPetAnimations } from '../pets/PetEntity';

const SPRITE_ASSETS: ReadonlyArray<[string, string]> = [
  ['house_exterior', './game-assets/sprites/house_exterior.png'],
  ['tree_oak', './game-assets/sprites/tree_oak.png'],
  ['tree_sakura', './game-assets/sprites/tree_sakura.png'],
  ['nature_bush', './game-assets/sprites/nature_bush.png'],
  ['nature_rock', './game-assets/sprites/nature_rock.png'],
  ['prop_barn', './game-assets/sprites/prop_barn.png'],
  ['prop_well', './game-assets/sprites/prop_well.png'],
  ['prop_mailbox', './game-assets/sprites/prop_mailbox.png'],
  ['prop_fence', './game-assets/sprites/prop_fence.png'],
  ['prop_bath', './game-assets/sprites/prop_bath.png'],
  ['prop_crate', './game-assets/sprites/prop_crate.png'],
  ['prop_food_bowl', './game-assets/sprites/prop_food_bowl.png'],
  ['prop_water_bowl', './game-assets/sprites/prop_water_bowl.png'],
  ['prop_pet_bed', './game-assets/sprites/prop_pet_bed.png'],
  ['prop_ball', './game-assets/sprites/prop_ball.png'],
  ['prop_scratch_post', './game-assets/sprites/prop_scratch_post.png'],
  ['prop_picnic', './game-assets/sprites/prop_picnic.png'],
  ['prop_door_mat', './game-assets/sprites/prop_door_mat.png'],
  ['furn_sofa', './game-assets/sprites/furn_sofa.png'],
  ['furn_bed', './game-assets/sprites/furn_bed.png'],
  ['furn_table', './game-assets/sprites/furn_table.png'],
  ['furn_wardrobe', './game-assets/sprites/furn_wardrobe.png'],
  ['furn_lamp', './game-assets/sprites/furn_lamp.png'],
  ['furn_kitchen', './game-assets/sprites/furn_kitchen.png'],
  ['animal_chicken', './game-assets/sprites/animal_chicken.png'],
  ['animal_cow', './game-assets/sprites/animal_cow.png'],
  ['animal_sheep', './game-assets/sprites/animal_sheep.png'],
  ['plot_dry', './game-assets/sprites/plot_dry.png'],
  ['plot_wet', './game-assets/sprites/plot_wet.png'],
  ['plot_locked', './game-assets/sprites/plot_locked.png'],
  ['crop_sprout', './game-assets/sprites/crop_sprout.png'],
  ['crop_growing', './game-assets/sprites/crop_growing.png'],
  ['crop_strawberry', './game-assets/sprites/crop_strawberry.png'],
  ['crop_carrot', './game-assets/sprites/crop_carrot.png'],
  ['crop_wheat', './game-assets/sprites/crop_wheat.png'],
  ['crop_sunflower', './game-assets/sprites/crop_sunflower.png'],
  ['fx_heart', './game-assets/sprites/fx_heart.png'],
  ['fx_sparkle', './game-assets/sprites/fx_sparkle.png'],
  ['fx_bubble', './game-assets/sprites/fx_bubble.png'],
  ['fx_zzz', './game-assets/sprites/fx_zzz.png'],
  ['fx_petal', './game-assets/sprites/fx_petal.png'],
];

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  preload(): void {
    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      engineEvents.emit('load:progress', { progress: Math.round(value * 100) });
    });

    for (const [key, url] of SPRITE_ASSETS) {
      this.load.image(key, url);
    }

    // Load animated 4x2 (8-frame, 160x160 bottom-aligned) pet sprite sheets
    this.load.spritesheet('cat_sheet', './game-assets/pets/cat_sheet.png', {
      frameWidth: 160,
      frameHeight: 160,
    });
    this.load.spritesheet('dog_sheet', './game-assets/pets/dog_sheet.png', {
      frameWidth: 160,
      frameHeight: 160,
    });
  }

  create(): void {
    registerPetAnimations(this, 'cat_sheet');
    registerPetAnimations(this, 'dog_sheet');
    engineEvents.emit('load:ready', { ready: true });
    this.scene.start('YardScene');
  }
}
