import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';
import { GAME_CONSTANTS } from '@spritebreach/shared';

export class BackpackItemSchema extends Schema {
  @type('string') instanceId = '';
  @type('string') catalogId = '';
  @type('string') name = '';
  @type('int16') weight = 1;
  @type('int32') value = 0;
  @type('string') category = 'relic';
  @type('string') rarity = 'common';
  @type('string') spriteType = '';
}

export class PlayerSchema extends Schema {
  @type('string') id = '';
  @type('string') nickname = 'Explorer';
  @type('string') suitColor = '#eab308';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') vy = 0;
  @type('float32') yaw = 0;
  @type('boolean') isSliding = false;
  @type('boolean') isGrounded = true;
  @type('int16') hp: number = GAME_CONSTANTS.MAX_HP;
  @type('int16') shield: number = GAME_CONSTANTS.MAX_SHIELD;
  @type('float32') stamina: number = GAME_CONSTANTS.MAX_STAMINA;
  @type('string') weaponId = 'pistol';
  @type('string') weaponRarity = 'common';
  @type('string') carriedSpriteType = '';
  @type('int16') backpackCapacity: number = GAME_CONSTANTS.BACKPACK_CAPACITY;
  @type([BackpackItemSchema]) backpack = new ArraySchema<BackpackItemSchema>();
  @type('boolean') alive = true;
  @type('boolean') extracted = false;
  @type('boolean') isBot = false;
  @type('int16') kills = 0;
  @type('float32') speedBoostUntil = 0;
}

export class WorldItemSchema extends Schema {
  @type('string') id = '';
  @type('string') kind = 'loot'; // 'loot' | 'weapon'
  @type('string') catalogId = '';
  @type('string') weaponId = '';
  @type('string') weaponRarity = 'common';
  @type('float32') x = 0;
  @type('float32') z = 0;
  @type('boolean') isSprite = false;
  @type('string') spriteType = '';
  @type('boolean') ownerDrop = false;
}

export class EntitySchema extends Schema {
  @type('string') id = '';
  @type('string') kind = 'bacteria'; // bacteria | camhead | watcher | mannequin | partygoer | smiler | glitch_phantom
  @type('float32') x = 0;
  @type('float32') z = 0;
  @type('float32') yaw = 0;
  @type('string') state = 'patrol'; // patrol | chase | stunned
  @type('int16') hp = 100;
}

export class ExtractionSchema extends Schema {
  @type('string') id = '';
  @type('float32') x = 0;
  @type('float32') z = 0;
  @type('string') status = 'idle'; // idle | counting
  @type('float32') countdown: number = GAME_CONSTANTS.EXTRACTION_COUNTDOWN_SEC;
  @type('string') triggeredBy = '';
}

export class RaidState extends Schema {
  @type('int32') seed = 1337;
  @type('string') phase = 'active'; // active | blackout | ended
  @type('float32') stormRadius = 115;
  @type('float32') timeRemaining: number = GAME_CONSTANTS.RAID_DURATION_SEC;
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type({ map: WorldItemSchema }) worldItems = new MapSchema<WorldItemSchema>();
  @type({ map: EntitySchema }) entities = new MapSchema<EntitySchema>();
  @type([ExtractionSchema]) extractions = new ArraySchema<ExtractionSchema>();
}
