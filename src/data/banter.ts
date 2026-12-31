export interface BanterLine {
  id: string;
  speaker: "vex" | "bram";
  text: string;
  playOnce?: boolean;
  playOncePerRun?: boolean;
  chance?: number;
  requiredLines?: string[];
  forbiddenLines?: string[];
  minRuns?: number;
  cooldown?: number;
  need?: Partial<{
    sanctuary: boolean;
    deaths: number;
    wins: number;
    bossKilled: string;
    diedTo: string;
    revive: boolean;
    duo: boolean;
    bossIntro: string;
    floor: number;
    combat: boolean;
    lowHp: boolean;
    hazard: boolean;
    firstRun: boolean;
  }>;
}

const RAW: [string, "vex" | "bram", string][] = [
  ["s1", "vex", "You snore like a kiln."],
  ["s2", "bram", "You kick like a mule."],
  ["s3", "vex", "Same dream. Worse ending."],
  ["s4", "bram", "We walk back in. Together."],
  ["s5", "vex", "I had the boss. Mostly."],
  ["s6", "bram", "Mostly is doing a lot of work."],
  ["s7", "vex", "Next time I lead."],
  ["s8", "bram", "Next time you listen."],
  ["s9", "vex", "The Keeper is judging us."],
  ["s10", "bram", "The Keeper can wait."],
  ["s11", "vex", "Your cape is smoking."],
  ["s12", "bram", "Your scarf is worse."],
  ["s13", "vex", "We almost had it."],
  ["s14", "bram", "Almost still counts as ash."],
  ["s15", "vex", "I am not mad."],
  ["s16", "bram", "You are a little mad."],
  ["s17", "vex", "Fine. A little."],
  ["s18", "bram", "Drink water. Then descend."],
  ["s19", "vex", "Did we win?"],
  ["s20", "bram", "We are standing. Yes."],
  ["s21", "vex", "That twin fight was rude."],
  ["s22", "bram", "Rude and loud."],
  ["s23", "vex", "I marked everything."],
  ["s24", "bram", "I shattered everything."],
  ["s25", "vex", "Teamwork. Disgusting."],
  ["s26", "bram", "Do it again."],
  ["s27", "vex", "You revived me late."],
  ["s28", "bram", "You died early."],
  ["s29", "vex", "Fair."],
  ["s30", "bram", "Always."],
  ["r1", "vex", "On your left."],
  ["r2", "bram", "I see them."],
  ["r3", "vex", "Dash through me."],
  ["r4", "bram", "Guard up."],
  ["r5", "vex", "Flask is thin."],
  ["r6", "bram", "Save one charge."],
  ["r7", "vex", "Nice shot."],
  ["r8", "bram", "Nice cut."],
  ["r9", "vex", "Too close."],
  ["r10", "bram", "Still breathing."],
  ["r11", "vex", "Hold the beam."],
  ["r12", "bram", "Beam is live."],
  ["r13", "vex", "I am down."],
  ["r14", "bram", "Coming."],
  ["r15", "vex", "Got you."],
  ["r16", "bram", "Do not do that again."],
  ["r17", "vex", "No promises."],
  ["r18", "bram", "Typical."],
  ["d1", "vex", "Duo unlocked. Finally."],
  ["d2", "bram", "Took you long enough."],
  ["d3", "vex", "That one is ours."],
  ["d4", "bram", "Ours hits harder."],
  ["b1", "vex", "Kiln Heart. Stay wide."],
  ["b2", "bram", "I will hold the front."],
  ["b3", "vex", "Bones. Break the anchors."],
  ["b4", "bram", "I have the right one."],
  ["b5", "vex", "Crown is splitting."],
  ["b6", "bram", "Watch the hunt mark."],
  ["b7", "vex", "Twins. Tether or guard."],
  ["b8", "bram", "I am on you."],
  ["k1", "vex", "Died to the kiln. Embarrassing."],
  ["k2", "bram", "The kiln does not care."],
  ["k3", "vex", "Ossuary floor ate me."],
  ["k4", "bram", "Jump sooner next time."],
  ["k5", "vex", "Vault plates. My fault."],
  ["k6", "bram", "We both missed the plate."],
  ["k7", "vex", "Spire wind. Rude."],
  ["k8", "bram", "Lean into it."],
  ["w1", "vex", "Clean descent."],
  ["w2", "bram", "Do not get cocky."],
  ["w3", "vex", "One more floor in my head."],
  ["w4", "bram", "There is no more floor."],
  ["w5", "vex", "We should eat."],
  ["w6", "bram", "After the Keeper speech."],
  ["x1", "vex", "First run nerves?"],
  ["x2", "bram", "First run hunger."],
  ["x3", "vex", "Third run. We know this."],
  ["x4", "bram", "Third run. Still loud."],
  ["x5", "vex", "You blinked."],
  ["x6", "bram", "You shouted."],
  ["x7", "vex", "Ping the shiny thing."],
  ["x8", "bram", "Already pinged."],
  ["x9", "vex", "Side room. Quick."],
  ["x10", "bram", "Quick is a lie."],
  ["x11", "vex", "Magma vent. Move."],
  ["x12", "bram", "Moving."],
  ["x13", "vex", "Floor is cracking."],
  ["x14", "bram", "Off the tile."],
  ["x15", "vex", "Plate needs both."],
  ["x16", "bram", "Standing."],
  ["x17", "vex", "Gust incoming."],
  ["x18", "bram", "Boots down."],
  ["x19", "vex", "I trust your aim."],
  ["x20", "bram", "I trust your nerve."],
  ["x21", "vex", "If I fall, joke later."],
  ["x22", "bram", "If you fall, I pull you up."],
  ["x23", "vex", "Sibling discount on revives."],
  ["x24", "bram", "Still costs an ember."],
  ["x25", "vex", "Worth it."],
  ["x26", "bram", "Always worth it."],
  ["x27", "vex", "Boss intro. Chin up."],
  ["x28", "bram", "Chin up. Shield up."],
  ["x29", "vex", "We look ridiculous."],
  ["x30", "bram", "We look ready."],
  ["x31", "vex", "Last ember. No pressure."],
  ["x32", "bram", "Lots of pressure."],
  ["x33", "vex", "Laugh after."],
  ["x34", "bram", "Laugh now. Hit harder."],
  ["x35", "vex", "You good?"],
  ["x36", "bram", "Good enough."],
  ["x37", "vex", "Good enough wins."],
  ["x38", "bram", "Then let us win."],
  ["x39", "vex", "Sanctuary smells like rain."],
  ["x40", "bram", "Sanctuary smells like soup."],
  ["x41", "vex", "Soup after victory."],
  ["x42", "bram", "Soup after survival."],
  ["x43", "vex", "Invite sent. Do not be late."],
  ["x44", "bram", "I am never late. You are early."],
  ["x45", "vex", "Room graph says boss is far."],
  ["x46", "bram", "Then we walk far. Together."],
];

export const BANTER: BanterLine[] = RAW.map(([id, speaker, text], index) => {
  const line: BanterLine = { id, speaker, text, chance: 0.85, cooldown: 8 };
  if (id.startsWith("s")) {
    line.need = { sanctuary: true, deaths: 0 };
    line.playOncePerRun = true;
  }
  if (id.startsWith("w")) line.need = { sanctuary: true, wins: 1 };
  if (id.startsWith("k")) line.need = { sanctuary: true, deaths: 1 };
  if (id === "k1" || id === "k2") line.need = { sanctuary: true, diedTo: "kilnHeart" };
  if (id === "k3" || id === "k4") line.need = { sanctuary: true, diedTo: "ossuaryHeart" };
  if (id === "k5" || id === "k6") line.need = { sanctuary: true, diedTo: "sovereign" };
  if (id === "k7" || id === "k8") line.need = { sanctuary: true, diedTo: "solis" };
  if (id.startsWith("d")) line.need = { duo: true };
  if (id.startsWith("b1") || id.startsWith("b2")) line.need = { bossIntro: "kilnHeart" };
  if (id.startsWith("b3") || id.startsWith("b4")) line.need = { bossIntro: "ossuaryHeart" };
  if (id.startsWith("b5") || id.startsWith("b6")) line.need = { bossIntro: "sovereign" };
  if (id.startsWith("b7") || id.startsWith("b8")) line.need = { bossIntro: "solis" };
  if (id === "r13" || id === "r14" || id === "r15" || id === "r16") line.need = { revive: true };
  if (id.startsWith("r") && !line.need) line.need = { combat: true };
  if (id === "r5" || id === "r6" || id === "r9" || id === "r10") line.need = { combat: true, lowHp: true };
  if (id === "x1" || id === "x2") line.need = { sanctuary: true, firstRun: true };
  if (id === "x3" || id === "x4") {
    line.need = { sanctuary: true };
    line.minRuns = 3;
  }
  if (id === "x9" || id === "x10") line.need = { combat: true, floor: 1 };
  if (id === "x11" || id === "x12") line.need = { combat: true, hazard: true, floor: 1 };
  if (id === "x13" || id === "x14") line.need = { combat: true, hazard: true, floor: 2 };
  if (id === "x15" || id === "x16") line.need = { combat: true, hazard: true, floor: 3 };
  if (id === "x17" || id === "x18") line.need = { combat: true, hazard: true, floor: 4 };
  if (id.startsWith("x") && !line.need) line.need = { sanctuary: true, wins: 1 };
  if (id === "s1") line.playOnce = true;
  if (id === "s2") line.requiredLines = ["s1"];
  if (id === "s6") line.forbiddenLines = ["w1"];
  if (index % 11 === 0) line.chance = 0.55;
  if (!line.need) line.need = { sanctuary: true };
  return line;
});
