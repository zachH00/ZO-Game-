# Vex & Bram Style Guide

Stylized, painterly, ink-lined co-op action. The illustration leads; 3D carries it.
Design leads art: if a choice looks nicer but reads worse in combat, choose readability.

## 1. References
- Approved portraits/turnarounds in /art/refs are the source of truth for each character.
- Attach the approved reference to every image or 3D generation. Keep an accepted mesh; do not regenerate a hero.

## 2. Silhouette
- Approve every character as a flat black silhouette at gameplay camera distance before color or detail.
- Vex: lean, angular, forward lean, sword as a long diagonal, trailing scarf.
- Bram: broader and squarer, distinct helm top, wide red cape, gun held to one side.
- Vex and Bram must be distinguishable from each other and from every enemy in silhouette.
- Enemies: one clear shape idea each; no enemy may share a hero's outline or signature color.

## 3. Shape language
- Heroes: Vex triangle-leaning (fast, sharp); Bram square-leaning (steady, strong).
- Hostile shapes use spikes, sharp angles and asymmetry. Friendly or safe objects use rounds and soft edges.

## 4. Palette
- Global: jewel tones, warm and rich, over darker mid-tone environments.
- Vex signature: teal. Bram signature: red. Keep both out of enemy and floor palettes.
- Each biome has its own allowed palette. List dominant, accent and forbidden hues per biome.
- Each boon family / element has one color used on its icon, projectile, trail and status effect.

## 5. Value rules
- Floors and walls: mid to dark.
- Heroes, enemies, pickups: brighter or more saturated than the floor.
- Brightest emissive values: light sources, abilities, exits, hostile telegraphs only.
- Hostile telegraphs and projectiles: at least 3:1 local contrast against the floor.
- Check every new scene in grayscale. Gameplay elements must still separate from the floor.

## 6. Materials and textures
- Painted base color with broad, visible brush strokes. No photo textures, no scanned noise.
- High roughness, low metalness except on real metal.
- Do not bake lighting or shadows into textures.
- Thin dark ink outlines on heroes, enemies, bosses and key props.

## 7. Lighting and camera
- Fixed angled co-op camera. Author props for that angle.
- Dark ambient light plus placed emissive sources (braziers, lava, runes).
- Fade or cut walls and tall props that hide either hero from the camera.

## 8. VFX
- One color per element, matching its boon family.
- One smear or ribbon per melee swing; a second only on charged attacks.
- Cut particle counts when the screen is busy. Never cover a telegraph.

## 9. Animation
- Every attack: anticipation pose, strike with smear, held impact, follow-through.
- Secondary motion on scarves, capes and hair.
- Distinct idles: Vex sword and scarf; Bram gun check and cape sway.

## 10. UI
- UI uses the same line, color and frame language as the art.
- Boon cards: one bold name, one short effect line, element color, rarity by border.
- Readable in about two seconds.

## 11. AI asset checklist
- Reference attached? Style bible pasted into the prompt?
- Silhouette test passed?
- Colors inside the biome palette? Signature colors reserved?
- Painted, not photographic?
- Checked in a gameplay screenshot at gameplay size?
