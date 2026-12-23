import Phaser from 'phaser';
import { engineEvents, getLatestWorldSnapshot } from '../core/eventBus';
import { registerPetAnimations } from '../pets/PetEntity';
import { resolveInitialWorldScene } from '../core/worldPersistence';
import { registerV07ProceduralTextures } from '../core/v07Textures';

const SPRITE_ASSETS: ReadonlyArray<[string, string]> = [
  // Core house & nature
  ['house_exterior', './game-assets/sprites/house_exterior.png'],
  ['tree_oak', './game-assets/sprites/tree_oak.png'],
  ['tree_sakura', './game-assets/sprites/tree_sakura.png'],
  ['nature_bush', './game-assets/sprites/nature_bush.png'],
  ['nature_rock', './game-assets/sprites/nature_rock.png'],

  // Barns, factories & market (Hay Day style)
  ['prop_barn', './game-assets/sprites/prop_barn.png'],
  ['prop_cow_barn', './game-assets/sprites/prop_cow_barn.png'],
  ['prop_coop', './game-assets/sprites/prop_coop.png'],
  ['prop_hay_bale', './game-assets/sprites/prop_hay_bale.png'],
  ['prop_trough', './game-assets/sprites/prop_trough.png'],
  ['prop_market_stall', './game-assets/sprites/prop_market_stall.png'],
  ['prop_order_board', './game-assets/sprites/prop_order_board.png'],
  ['prop_delivery_truck', './game-assets/sprites/prop_delivery_truck.png'],
  ['prop_barn_storage', './game-assets/sprites/prop_barn_storage.png'],
  ['prop_farm_tool_station', './game-assets/sprites/prop_farm_tool_station.png'],
  ['factory_feed_mill', './game-assets/sprites/factory_feed_mill.png'],
  ['factory_windmill_sails', './game-assets/sprites/factory_windmill_sails.png'],
  ['factory_bakery', './game-assets/sprites/factory_bakery.png'],
  ['factory_dairy', './game-assets/sprites/factory_dairy.png'],
  ['factory_jam', './game-assets/sprites/factory_jam.png'],

  // Courtyard, pet care, bath & fishing
  ['prop_well', './game-assets/sprites/prop_well.png'],
  ['prop_mailbox', './game-assets/sprites/prop_mailbox.png'],
  ['prop_fence', './game-assets/sprites/prop_fence.png'],
  ['prop_bath', './game-assets/sprites/prop_bath.png'],
  ['prop_sponge', './game-assets/sprites/prop_sponge.png'],
  ['prop_rubber_duck', './game-assets/sprites/prop_rubber_duck.png'],
  ['prop_fishing_dock', './game-assets/sprites/prop_fishing_dock.png'],
  ['prop_bobber', './game-assets/sprites/prop_bobber.png'],
  ['prop_crate', './game-assets/sprites/prop_crate.png'],
  ['prop_food_bowl', './game-assets/sprites/prop_food_bowl.png'],
  ['prop_water_bowl', './game-assets/sprites/prop_water_bowl.png'],
  ['prop_pet_bed', './game-assets/sprites/prop_pet_bed.png'],
  ['prop_ball', './game-assets/sprites/prop_ball.png'],
  ['prop_scratch_post', './game-assets/sprites/prop_scratch_post.png'],
  ['prop_picnic', './game-assets/sprites/prop_picnic.png'],
  ['prop_door_mat', './game-assets/sprites/prop_door_mat.png'],

  // Expanded garden decor
  ['deco_bench_wood', './game-assets/sprites/deco_bench_wood.png'],
  ['deco_lantern_garden', './game-assets/sprites/deco_lantern_garden.png'],
  ['deco_arch_flower', './game-assets/sprites/deco_arch_flower.png'],
  ['deco_fountain', './game-assets/sprites/deco_fountain.png'],
  ['deco_swing', './game-assets/sprites/deco_swing.png'],
  ['deco_tent', './game-assets/sprites/deco_tent.png'],
  ['deco_flower_bed', './game-assets/sprites/deco_flower_bed.png'],
  ['deco_fruit_tree', './game-assets/sprites/deco_fruit_tree.png'],

  // Fish sprites
  ['fish_common', './game-assets/sprites/fish_common.png'],
  ['fish_koi', './game-assets/sprites/fish_koi.png'],
  ['fish_rare', './game-assets/sprites/fish_rare.png'],
  ['fish_legend', './game-assets/sprites/fish_legend.png'],

  // House interior furniture
  ['furn_sofa', './game-assets/sprites/furn_sofa.png'],
  ['furn_bed', './game-assets/sprites/furn_bed.png'],
  ['furn_table', './game-assets/sprites/furn_table.png'],
  ['furn_wardrobe', './game-assets/sprites/furn_wardrobe.png'],
  ['furn_lamp', './game-assets/sprites/furn_lamp.png'],
  ['furn_kitchen', './game-assets/sprites/furn_kitchen.png'],

  // Farm animals & crops
  ['animal_chicken', './game-assets/sprites/animal_chicken.png'],
  ['animal_duck', './game-assets/sprites/animal_duck.png'],
  ['animal_cow', './game-assets/sprites/animal_cow.png'],
  ['animal_pig', './game-assets/sprites/animal_pig.png'],
  ['animal_sheep', './game-assets/sprites/animal_sheep.png'],
  ['animal_goat', './game-assets/sprites/animal_goat.png'],
  ['plot_dry', './game-assets/sprites/plot_dry.png'],
  ['plot_wet', './game-assets/sprites/plot_wet.png'],
  ['plot_locked', './game-assets/sprites/plot_locked.png'],
  ['crop_sprout', './game-assets/sprites/crop_sprout.png'],
  ['crop_growing', './game-assets/sprites/crop_growing.png'],
  ['crop_strawberry', './game-assets/sprites/crop_strawberry.png'],
  ['crop_carrot', './game-assets/sprites/crop_carrot.png'],
  ['crop_wheat', './game-assets/sprites/crop_wheat.png'],
  ['crop_corn', './game-assets/sprites/crop_corn.png'],
  ['crop_soybean', './game-assets/sprites/crop_soybean.png'],
  ['crop_sugarcane', './game-assets/sprites/crop_sugarcane.png'],
  ['crop_radish', './game-assets/sprites/crop_radish.png'],
  ['crop_tomato', './game-assets/sprites/crop_tomato.png'],
  ['crop_tulip', './game-assets/sprites/crop_tulip.png'],
  ['crop_pumpkin', './game-assets/sprites/crop_pumpkin.png'],
  ['crop_sunflower', './game-assets/sprites/crop_sunflower.png'],

  // VFX
  ['fx_heart', './game-assets/sprites/fx_heart.png'],
  ['fx_sparkle', './game-assets/sprites/fx_sparkle.png'],
  ['fx_bubble', './game-assets/sprites/fx_bubble.png'],
  ['fx_zzz', './game-assets/sprites/fx_zzz.png'],
  ['fx_petal', './game-assets/sprites/fx_petal.png'],
  ['fx_fish_alert', './game-assets/sprites/fx_fish_alert.png'],
];

const PET_SHEETS: ReadonlyArray<[string, string]> = [
  ['cat_sheet', './game-assets/pets/cat_sheet.png'],
  ['dog_sheet', './game-assets/pets/dog_sheet.png'],
  ['shiba_sheet', './game-assets/pets/shiba_sheet.png'],
  ['bunny_sheet', './game-assets/pets/bunny_sheet.png'],
  ['panda_sheet', './game-assets/pets/panda_sheet.png'],
  ['fox_sheet', './game-assets/pets/fox_sheet.png'],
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

    // Load all 5 hand-painted animated 4x2 (8-frame, 160x160 bottom-aligned) pet sprite sheets
    for (const [key, url] of PET_SHEETS) {
      this.load.spritesheet(key, url, {
        frameWidth: 160,
        frameHeight: 160,
      });
    }
  }

  create(): void {
    registerV07ProceduralTextures(this);
    for (const [key] of PET_SHEETS) {
      registerPetAnimations(this, key);
    }
    // Resume directly into the persisted scene (YardScene or HouseScene) on reload!
    const snap = getLatestWorldSnapshot();
    const initial = snap ? resolveInitialWorldScene(snap.pets) : 'yard';
    const sceneKey = initial === 'house' ? 'HouseScene' : 'YardScene';
    this.scene.start(sceneKey, { snapshot: snap });
    engineEvents.emit('load:ready', { ready: true });
  }
}
