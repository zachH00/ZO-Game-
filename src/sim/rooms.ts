export type BiomeId = "kiln" | "ossuary" | "vault" | "spire";
export type RoomRule = "magma" | "collapse" | "plates" | "gust";

export interface RoomTemplate {
  id: string;
  biome: BiomeId;
  name: string;
  pillars: { x: number; y: number; r: number }[];
  sideReward: { x: number; y: number };
}

export type FloorKind = "start" | "combat" | "puzzle" | "side" | "boss" | "shop" | "fountain" | "elite";

export interface FloorNode {
  id: number;
  room: number;
  kind: FloorKind;
  links: number[];
  depth: number;
}

export function roomKindFor(room: number, boss: boolean): FloorKind {
  if (boss || room >= 12) return "boss";
  if (room <= 1) return "start";
  if (room === 2 || room === 9) return "puzzle";
  if (room === 4) return "shop";
  if (room === 7) return "fountain";
  if (room === 6 || room === 11) return "elite";
  if (room === 5 || room === 10) return "side";
  return "combat";
}

const TEMPLATES: RoomTemplate[] = [
  { id: "kiln-cross", biome: "kiln", name: "Cross vents", pillars: [{ x: 340, y: 240, r: 28 }, { x: 940, y: 250, r: 28 }, { x: 360, y: 520, r: 26 }, { x: 920, y: 510, r: 26 }], sideReward: { x: 180, y: 180 } },
  { id: "kiln-lane", biome: "kiln", name: "Ash lane", pillars: [{ x: 420, y: 200, r: 24 }, { x: 860, y: 200, r: 24 }, { x: 640, y: 480, r: 30 }], sideReward: { x: 1100, y: 180 } },
  { id: "kiln-ring", biome: "kiln", name: "Kiln ring", pillars: [{ x: 300, y: 300, r: 26 }, { x: 980, y: 300, r: 26 }, { x: 640, y: 180, r: 22 }], sideReward: { x: 180, y: 560 } },
  { id: "kiln-split", biome: "kiln", name: "Split forge", pillars: [{ x: 500, y: 280, r: 22 }, { x: 780, y: 420, r: 22 }, { x: 640, y: 200, r: 26 }], sideReward: { x: 1100, y: 560 } },
  { id: "oss-well", biome: "ossuary", name: "Glass well", pillars: [{ x: 420, y: 220, r: 24 }, { x: 860, y: 220, r: 24 }, { x: 640, y: 360, r: 30 }, { x: 300, y: 470, r: 22 }, { x: 980, y: 470, r: 22 }], sideReward: { x: 200, y: 200 } },
  { id: "oss-bridge", biome: "ossuary", name: "Bone bridge", pillars: [{ x: 360, y: 360, r: 20 }, { x: 920, y: 360, r: 20 }, { x: 640, y: 200, r: 24 }], sideReward: { x: 1080, y: 200 } },
  { id: "oss-nook", biome: "ossuary", name: "Quiet nook", pillars: [{ x: 280, y: 240, r: 22 }, { x: 1000, y: 480, r: 22 }, { x: 640, y: 500, r: 26 }], sideReward: { x: 200, y: 540 } },
  { id: "oss-teeth", biome: "ossuary", name: "Glass teeth", pillars: [{ x: 460, y: 260, r: 18 }, { x: 820, y: 260, r: 18 }, { x: 460, y: 460, r: 18 }, { x: 820, y: 460, r: 18 }], sideReward: { x: 1080, y: 540 } },
  { id: "vault-court", biome: "vault", name: "Crown court", pillars: [{ x: 300, y: 300, r: 26 }, { x: 980, y: 300, r: 26 }, { x: 640, y: 200, r: 22 }, { x: 500, y: 520, r: 24 }, { x: 800, y: 520, r: 24 }], sideReward: { x: 190, y: 190 } },
  { id: "vault-gate", biome: "vault", name: "Low gate", pillars: [{ x: 400, y: 180, r: 22 }, { x: 880, y: 180, r: 22 }, { x: 640, y: 400, r: 28 }], sideReward: { x: 1090, y: 190 } },
  { id: "vault-well", biome: "vault", name: "Coin well", pillars: [{ x: 320, y: 480, r: 24 }, { x: 960, y: 480, r: 24 }, { x: 640, y: 240, r: 26 }], sideReward: { x: 190, y: 550 } },
  { id: "vault-split", biome: "vault", name: "Split hall", pillars: [{ x: 520, y: 220, r: 20 }, { x: 760, y: 220, r: 20 }, { x: 520, y: 500, r: 20 }, { x: 760, y: 500, r: 20 }], sideReward: { x: 1090, y: 550 } },
  { id: "spire-eye", biome: "spire", name: "Spire eye", pillars: [{ x: 280, y: 210, r: 22 }, { x: 1000, y: 210, r: 22 }, { x: 360, y: 530, r: 20 }, { x: 920, y: 530, r: 20 }], sideReward: { x: 180, y: 180 } },
  { id: "spire-gale", biome: "spire", name: "Gale walk", pillars: [{ x: 400, y: 300, r: 20 }, { x: 880, y: 300, r: 20 }, { x: 640, y: 180, r: 24 }], sideReward: { x: 1100, y: 180 } },
  { id: "spire-mirror", biome: "spire", name: "Mirror shelf", pillars: [{ x: 300, y: 400, r: 22 }, { x: 980, y: 400, r: 22 }, { x: 640, y: 520, r: 24 }], sideReward: { x: 180, y: 560 } },
  { id: "spire-crown", biome: "spire", name: "High crown", pillars: [{ x: 480, y: 240, r: 20 }, { x: 800, y: 240, r: 20 }, { x: 640, y: 420, r: 28 }], sideReward: { x: 1100, y: 560 } },
];

export function biomeForFloor(floor: number): BiomeId {
  if (floor >= 4) return "spire";
  if (floor === 3) return "vault";
  if (floor === 2) return "ossuary";
  return "kiln";
}

export function floorRule(floor: number): RoomRule {
  const biome = biomeForFloor(floor);
  if (biome === "ossuary") return "collapse";
  if (biome === "vault") return "plates";
  if (biome === "spire") return "gust";
  return "magma";
}

export function templatesFor(biome: BiomeId): RoomTemplate[] {
  return TEMPLATES.filter((item) => item.biome === biome);
}

export function pickTemplate(floor: number, room: number, seed: number): RoomTemplate {
  const list = templatesFor(biomeForFloor(floor));
  const idx = Math.abs(seed + floor * 17 + room * 31) % list.length;
  return list[idx]!;
}

export function buildFloorGraph(seed: number, floor: number): FloorNode[] {
  const nodes: FloorNode[] = [];
  for (let room = 1; room <= 12; room++) {
    const kind = roomKindFor(room, room === 12);
    const links = room >= 12 ? [room - 2] : room === 11 ? [room - 2, room - 1] : [room, Math.min(12, room + 1)];
    nodes.push({ id: room - 1, room, kind, links, depth: room - 1 });
  }
  if ((seed + floor) % 2 === 0) nodes[4]!.links.push(6);
  const boss = nodes.reduce((best, node) => (node.depth > best.depth ? node : best), nodes[0]!);
  boss.kind = "boss";
  return nodes;
}

export type DoorReward = "boon" | "heart" | "coin" | "hammer" | "duo" | "boss" | "meta";

export interface DoorChoice {
  node: number;
  room: number;
  kind: FloorNode["kind"];
  reward: DoorReward;
  icon: string;
}

export function rewardIcon(reward: DoorReward): string {
  if (reward === "heart") return "♥";
  if (reward === "coin") return "◆";
  if (reward === "hammer") return "⚒";
  if (reward === "duo") return "◎";
  if (reward === "boss") return "♛";
  if (reward === "meta") return "✧";
  return "★";
}

export function rewardForKind(kind: FloorKind, index: number): DoorReward {
  if (kind === "boss") return "boss";
  if (kind === "fountain") return "heart";
  if (kind === "shop") return "hammer";
  if (kind === "puzzle" || kind === "side") return "coin";
  if (kind === "elite") return index % 2 === 0 ? "duo" : "meta";
  return "boon";
}

export function doorChoices(seed: number, floor: number, room: number): DoorChoice[] {
  const graph = buildFloorGraph(seed, floor);
  const here = graph.find((node) => node.room === room) ?? graph[0]!;
  if (here.kind === "boss") return [];
  const next = here.links
    .map((id) => graph.find((node) => node.id === id))
    .filter((node): node is FloorNode => !!node && node.id !== here.id && node.depth >= here.depth);
  const pool = next.length >= 2 ? next.slice(0, 2) : graph.filter((node) => node.depth === here.depth + 1);
  const later = graph.filter((node) => node.room > here.room).sort((a, b) => a.room - b.room);
  let picked = pool.filter((node) => node.room > here.room).slice(0, 2);
  if (picked.length < 2) picked = later.slice(0, 2);
  if (picked.length === 1) picked.push(later[1] ?? later[0]!);
  if (picked[0] && picked[1] && picked[0].id === picked[1].id && later[1]) picked[1] = later[1];
  return picked.slice(0, 2).map((node, index) => {
    const reward = rewardForKind(node.kind, seed + floor + room + index);
    return { node: node.id, room: node.room, kind: node.kind, reward, icon: rewardIcon(reward) };
  });
}

export function bossIsFarthest(nodes: FloorNode[]): boolean {
  const boss = nodes.find((node) => node.kind === "boss");
  if (!boss) return false;
  return nodes.every((node) => node.depth <= boss.depth);
}
