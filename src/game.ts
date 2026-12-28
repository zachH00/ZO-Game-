import { Sfx } from "./audio/sfx";
import { draftChoices, FLOOR_NAMES, keeperLine, type Boon } from "./content";
import { Input, emptyIntent, type Intent } from "./input/input";
import { Renderer } from "./render/renderer";
import { thinkPartner } from "./sim/ai";
import { adaptFloor, createDuoStats, type FloorAdapt } from "./sim/director";
import { CombatWorld } from "./sim/world";
import type { CharId } from "./sim/types";

type Scene = "title" | "select" | "sanctuary" | "combat" | "draft" | "adapt" | "story" | "victory";
type Mode = "solo" | "coop";

export class Game {
  private renderer: Renderer;
  private input: Input;
  private sfx = new Sfx();
  private world = new CombatWorld();
  private scene: Scene = "title";
  private mode: Mode = "solo";
  private p1Char: CharId = "vex";
  private controlled: CharId = "vex";
  private floor = 1;
  private room = 1;
  private roomsPerFloor = 3;
  private deaths = 0;
  private wins = 0;
  private lastKiller: string | null = null;
  private showHints = true;
  private banner = "";
  private bannerT = 0;
  private adapt: FloorAdapt | null = null;
  private draftOwner: CharId = "vex";
  private draftPicks: Boon[] = [];
  private taken = new Set<string>();
  private last = performance.now();
  private prev: Record<CharId, Intent> = { vex: emptyIntent(), bram: emptyIntent() };
  private fps = 60;
  private frames = 0;
  private fpsClock = 0;
  overlay: HTMLElement;
  hud: HTMLElement;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement, hud: HTMLElement) {
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.overlay = overlay;
    this.hud = hud;
    this.renderer.resize(canvas);
    window.addEventListener("resize", () => this.renderer.resize(canvas));
    canvas.addEventListener("mousemove", (e) => {
      const v = this.renderer.toView(e.clientX, e.clientY, canvas);
      this.input.mouse.x = v.x;
      this.input.mouse.y = v.y;
    });
    this.renderMenus();
    requestAnimationFrame((t) => this.frame(t));
    (window as unknown as { __ZO_GAME__: Game }).__ZO_GAME__ = this;
  }

  getDebug() {
    return { scene: this.scene, fps: this.fps, floor: this.floor, room: this.room, enemies: this.world.enemies.length };
  }

  debugEnter(floor: number, boss = false): void {
    this.floor = floor;
    this.room = boss ? this.roomsPerFloor + 1 : 1;
    this.startRoom();
  }

  startSolo(as: CharId): void {
    this.mode = "solo";
    this.p1Char = as;
    this.controlled = as;
    this.enterSanctuary();
  }

  startCoop(): void {
    this.mode = "coop";
    this.p1Char = "vex";
    this.controlled = "vex";
    this.enterSanctuary();
  }

  private enterSanctuary(): void {
    this.scene = "sanctuary";
    this.world = new CombatWorld();
    this.taken.clear();
    this.floor = 1;
    this.room = 1;
    this.renderMenus();
  }

  private beginRun(): void {
    this.floor = 1;
    this.room = 1;
    this.world.flask.charges = this.world.flask.maxCharges;
    this.world.revive.soulEmbers = 3;
    this.world.stats = createDuoStats();
    this.startRoom();
  }

  private startRoom(): void {
    const boss = this.room > this.roomsPerFloor;
    const bias = this.adapt?.spawnBias ?? ["ashWretch", "kilnSpitter"];
    this.world.startRoom(this.floor, this.room, boss, bias);
    this.scene = "combat";
    this.banner = boss
      ? this.floor === 3
        ? "The Split Sovereign"
        : this.floor === 2
          ? "Ossuary Heart"
          : "Kiln Heart"
      : `${FLOOR_NAMES[this.floor]} — Room ${this.room}`;
    this.bannerT = 2.2;
    this.renderMenus();
  }

  private frame(now: number): void {
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    this.frames += 1;
    this.fpsClock += dt;
    if (this.fpsClock >= 0.5) {
      this.fps = this.frames / this.fpsClock;
      this.frames = 0;
      this.fpsClock = 0;
    }

    if (this.input.consume("KeyM")) this.sfx.toggle();
    if (this.input.consume("KeyH")) this.showHints = !this.showHints;
    if (this.scene === "combat" && this.mode === "solo" && this.input.consume("Tab")) {
      this.controlled = this.controlled === "vex" ? "bram" : "vex";
      this.sfx.ui();
    }

    if (this.scene === "combat") this.stepCombat(dt);
    if (this.bannerT > 0) this.bannerT -= dt;

    if (this.scene === "combat") this.renderer.drawWorld(this.world, this.world.shake);
    else this.renderer.drawSanctuaryBackdrop(this.scene === "sanctuary" ? 1 : 0.82);
    this.paintHud();
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  private stepCombat(dt: number): void {
    const p1 = this.input.p1(this.world.players[this.mode === "coop" ? "vex" : this.controlled], (x, y) => ({ x, y }));
    let intents: Record<CharId, Intent>;
    if (this.mode === "coop") {
      const p2 = this.input.p2();
      if (this.p1Char === "bram") {
        intents = { vex: p2, bram: p1 };
      } else {
        intents = { vex: p1, bram: p2 };
      }
    } else {
      const human = p1;
      if (this.controlled === "bram") {
        human.shield = this.input.keys.has("KeyK") || this.input.mouse.right;
        human.ability = this.input.keys.has("KeyL");
        human.pulse = this.input.keys.has("KeyR");
        human.attack = this.input.mouse.down || this.input.keys.has("KeyJ");
        human.dash = this.input.keys.has("KeyK") || this.input.mouse.right;
      }
      intents = {
        vex: this.controlled === "vex" ? human : thinkPartner(this.world, "vex"),
        bram: this.controlled === "bram" ? human : thinkPartner(this.world, "bram"),
      };
    }

    const raw = { vex: { ...intents.vex }, bram: { ...intents.bram } };
    intents = {
      vex: this.edge(raw.vex, this.prev.vex),
      bram: this.edge(raw.bram, this.prev.bram),
    };
    this.prev = raw;

    this.world.step(dt, intents);
    for (const ev of this.world.events) {
      if (ev.type === "hit") this.sfx.hit();
      if (ev.type === "mark") this.sfx.mark();
      if (ev.type === "shatter") this.sfx.shatter();
      if (ev.type === "dash") this.sfx.dash();
      if (ev.type === "beam") this.sfx.beam();
      if (ev.type === "parry") this.sfx.parry();
      if (ev.type === "flask") this.sfx.flask();
      if (ev.type === "hurt") this.sfx.hurt();
      if (ev.type === "boom") this.sfx.boom();
    }

    const outcome = this.world.outcome();
    if (outcome === "permadeath") {
      this.deaths += 1;
      this.lastKiller = this.world.lastKiller;
      this.scene = "story";
      this.sfx.boom();
      this.renderMenus();
    } else if (outcome === "cleared") {
      this.world.refillFlaskPartial();
      if (this.room > this.roomsPerFloor) {
        if (this.floor >= 3) {
          this.wins += 1;
          this.scene = "victory";
          this.renderMenus();
        } else {
          this.adapt = adaptFloor(this.world.stats);
          this.scene = "adapt";
          this.renderMenus();
        }
      } else {
        this.openDraft("vex");
      }
    }
  }

  private openDraft(owner: CharId): void {
    this.draftOwner = owner;
    this.draftPicks = draftChoices(owner, this.taken);
    this.scene = "draft";
    this.renderMenus();
  }

  pickBoon(id: string): void {
    this.taken.add(id);
    this.world.applyBoon(id);
    if (id === "risk-glass") {
      this.world.players.vex.maxHp -= 8;
      this.world.players.bram.maxHp -= 8;
      this.world.flask.charges = Math.max(0, this.world.flask.charges - 1);
    }
    this.sfx.ui();
    if (this.draftOwner === "vex") this.openDraft("bram");
    else {
      this.room += 1;
      this.startRoom();
    }
  }

  continueAdapt(): void {
    this.floor += 1;
    this.room = 1;
    this.banner = this.adapt?.telegraph ?? "";
    this.startRoom();
  }

  continueStory(): void {
    this.enterSanctuary();
  }

  private abilitySlot(label: string, key: string, cd: number, max: number): string {
    const ready = cd <= 0.02;
    const pct = ready ? 100 : Math.max(0, 100 - (cd / Math.max(0.01, max)) * 100);
    return `<div class="slot ${ready ? "ready" : ""}"><b>${label}</b><span>${key}</span><i style="width:${pct}%"></i></div>`;
  }

  private edge(now: Intent, prev: Intent): Intent {
    return {
      ...now,
      dash: now.dash && !prev.dash,
      ability: now.ability && !prev.ability,
      flask: now.flask && !prev.flask,
      pulse: now.pulse && !prev.pulse,
    };
  }

  private paintHud(): void {
    if (this.scene !== "combat") {
      this.hud.innerHTML = "";
      return;
    }
    const v = this.world.players.vex;
    const b = this.world.players.bram;
    const pads = this.input.padsConnected;
    this.hud.innerHTML = `
      <div class="hud-top">
        <div class="portrait vex">
          <div class="badge">VX</div>
          <div>
            <div class="name">Vex · Spark ${v.state !== "alive" ? "· BLEEDING" : ""}</div>
            <div class="bar"><i style="width:${(v.hp / v.maxHp) * 100}%"></i></div>
          </div>
        </div>
        <div class="mid-hud">
          <div>${FLOOR_NAMES[this.floor]} · ${this.room > this.roomsPerFloor ? "Boss" : `Room ${this.room}`}</div>
          <div class="flask">Soul Flask ${"◆".repeat(this.world.flask.charges)}${"◇".repeat(Math.max(0, this.world.flask.maxCharges - this.world.flask.charges))}</div>
          <div>Embers ${this.world.revive.soulEmbers} · Tether ${this.world.players.bram.pulseCd <= 0 ? "READY" : "charging"}</div>
        </div>
        <div class="portrait bram">
          <div class="badge">BW</div>
          <div>
            <div class="name">Bram · Ward ${b.state !== "alive" ? "· BLEEDING" : ""}</div>
            <div class="bar"><i style="width:${(b.hp / b.maxHp) * 100}%"></i></div>
          </div>
        </div>
      </div>
      ${this.bannerT > 0 && this.room > this.roomsPerFloor ? `<div class="banner">${this.banner}</div>` : ""}
      <div class="ability-bar">
        ${this.abilitySlot("Attack", "LMB / J", v.attackCd, this.controlled === "vex" || this.mode === "coop" ? 0.2 : 0.42)}
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Shield" : "Dash", "RMB / K", (this.mode === "solo" && this.controlled === "bram" ? b : v).dashCd, 0.7)}
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Slam" : "Anchor", "L", (this.mode === "solo" && this.controlled === "bram" ? b : v).abilityCd, 3.4)}
        ${this.abilitySlot("Tether", "R", b.pulseCd, 3.8)}
        ${this.abilitySlot("Flask", "Space", this.world.flask.charges > 0 ? 0 : 1, 1)}
      </div>
      ${
        this.showHints
          ? `<div class="controls">
              ${
                this.mode === "solo"
                  ? `Solo: WASD move · Mouse aim · Tab swap (${this.controlled}) · H hints · M mute`
                  : `P1 WASD+Mouse · P2 Arrows / U P I O · Pads: ${pads} · H hints · M mute`
              }
            </div>`
          : ""
      }
      <button class="ghost mute" id="muteBtn">${this.sfx.muted ? "Unmute" : "Mute"}</button>
    `;
    this.hud.querySelector("#muteBtn")?.addEventListener("click", () => this.sfx.toggle());
  }

  private renderMenus(): void {
    if (this.scene === "combat") {
      this.overlay.innerHTML = "";
      return;
    }
    if (this.scene === "title") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Two-player co-op roguelike</p>
          <h1>Vex & Bram</h1>
          <p class="lede">Mark. Shatter. Cross the Tether. A punishing Sanctuary descent for Zach and Owen — playable tonight on a desktop PC.</p>
          <div class="row">
            <button class="primary" id="toSelect">Enter the Sanctuary</button>
          </div>
          <p class="hintline">Desktop keyboard, shared 2P keys, and Gamepad API. H toggles hints in combat.</p>
        </div></div>`;
      this.overlay.querySelector("#toSelect")?.addEventListener("click", () => {
        this.scene = "select";
        this.sfx.ui();
        this.renderMenus();
      });
      return;
    }
    if (this.scene === "select") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Choose your descent</p>
          <h2>Who walks with whom?</h2>
          <p class="lede">Vex Marks and Anchors. Bram Shields, Shatters, and fires the Tether Beam. In solo, Tab swaps who you drive.</p>
          <div class="row">
            <button class="choice selected" id="soloVex">Solo + AI · Play Vex</button>
            <button class="choice ward" id="soloBram">Solo + AI · Play Bram</button>
            <button class="choice" id="coop">Local 2P Co-op</button>
          </div>
          <p class="hintline">P2: Arrow keys · U shield · P / Numpad5 attack · I slam · O pulse · Right Shift flask. Plug in 1–2 controllers anytime.</p>
        </div></div>`;
      this.overlay.querySelector("#soloVex")?.addEventListener("click", () => this.startSolo("vex"));
      this.overlay.querySelector("#soloBram")?.addEventListener("click", () => this.startSolo("bram"));
      this.overlay.querySelector("#coop")?.addEventListener("click", () => this.startCoop());
      return;
    }
    if (this.scene === "sanctuary") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Sanctuary Hub</p>
          <h2>The Keeper waits</h2>
          <p class="lede">${keeperLine(this.deaths, this.lastKiller, this.wins)}</p>
          <div class="row">
            <button class="primary" id="descend">Descend — Floor 1: The Sunken Kiln</button>
            <button class="ghost" id="rechoose">Change seats</button>
          </div>
          <p class="hintline">Deaths ${this.deaths} · Crowns broken ${this.wins}. Floor boons are lost on permadeath.</p>
        </div></div>`;
      this.overlay.querySelector("#descend")?.addEventListener("click", () => this.beginRun());
      this.overlay.querySelector("#rechoose")?.addEventListener("click", () => {
        this.scene = "select";
        this.renderMenus();
      });
      return;
    }
    if (this.scene === "draft") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Boon draft · ${this.draftOwner === "vex" ? "Vex" : "Bram"}</p>
          <h2>Take a gift. Leave a debt.</h2>
          <div class="cards">
            ${this.draftPicks
              .map(
                (b) => `<button class="card" data-boon="${b.id}"><strong>${b.name}</strong><span>${b.desc}</span></button>`,
              )
              .join("")}
          </div>
        </div></div>`;
      this.overlay.querySelectorAll("[data-boon]").forEach((el) => {
        el.addEventListener("click", () => this.pickBoon((el as HTMLElement).dataset.boon!));
      });
      return;
    }
    if (this.scene === "adapt") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Floor ${this.floor} cleared</p>
          <h2>${this.adapt?.telegraph ?? "The Dungeon Adapts."}</h2>
          <p class="lede">The next floor has been listening. ${FLOOR_NAMES[this.floor + 1] ?? ""} waits below.</p>
          <button class="primary" id="nextFloor">Open the next gate</button>
        </div></div>`;
      this.overlay.querySelector("#nextFloor")?.addEventListener("click", () => this.continueAdapt());
      return;
    }
    if (this.scene === "story") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Permadeath</p>
          <h2>The run goes cold</h2>
          <p class="lede">${keeperLine(this.deaths, this.lastKiller, this.wins)}</p>
          <button class="primary" id="backHub">Return to the Sanctuary</button>
        </div></div>`;
      this.overlay.querySelector("#backHub")?.addEventListener("click", () => this.continueStory());
      return;
    }
    if (this.scene === "victory") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">The Crown Vault opens</p>
          <h2>The Split Sovereign falls</h2>
          <p class="lede">${keeperLine(this.deaths, this.lastKiller, this.wins)}</p>
          <button class="primary" id="again">Return to the Sanctuary</button>
        </div></div>`;
      this.overlay.querySelector("#again")?.addEventListener("click", () => this.enterSanctuary());
    }
  }
}

