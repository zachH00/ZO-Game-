import type { Player, SoulFlask } from "./types";

export function createFlask(charges = 3): SoulFlask {
  return { charges, maxCharges: charges, healAmount: 35 };
}

export interface DrinkResult {
  ok: boolean;
  healed: number;
  reason?: "empty" | "full" | "downed";
}

export function drinkFlask(flask: SoulFlask, player: Player): DrinkResult {
  if (player.state !== "alive") return { ok: false, healed: 0, reason: "downed" };
  if (flask.charges <= 0) return { ok: false, healed: 0, reason: "empty" };
  if (player.hp >= player.maxHp) return { ok: false, healed: 0, reason: "full" };
  const healed = Math.min(flask.healAmount, player.maxHp - player.hp);
  player.hp += healed;
  flask.charges -= 1;
  return { ok: true, healed };
}
