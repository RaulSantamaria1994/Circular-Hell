import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BUILDING_IDS,
  buildingFits,
  createGame,
  type GameState,
  POWER_IDS,
  type Sector,
  TILES,
  viewFor,
} from "../src/engine/index.ts";
import { Hand } from "../src/ui/Hand.tsx";
import { demonNotes, sectorNotes, sharedReason, wheelNotes } from "../src/ui/help.ts";
import { Missions } from "../src/ui/Missions.tsx";
import { Powers } from "../src/ui/Powers.tsx";
import { SectorPanel } from "../src/ui/SectorPanel.tsx";
import { BUILDING_TEXT, CARD_TEXT, MISSION_TEXT } from "../src/ui/text.ts";
import { army, endTurn, openGame, place, sectorAt } from "./helpers.ts";

const notesOf = (state: GameState, sector: Sector) => {
  const view = viewFor(state, 0);
  return sectorNotes(view, view.sectors[sector.id]);
};
const textOf = (notes: { title: string; line: string; more: string[] }[]) =>
  notes.map(({ title, line, more }) => [title, line, ...more].join(" ")).join("\n");
const none = () => {};
/** El panel de un sector en el turno del primer demonio, sin tropas elegidas. */
function panelOf(state: GameState, sector: Sector) {
  const view = viewFor(state, 0);
  return renderToStaticMarkup(
    createElement(SectorPanel, {
      view,
      sector: view.sectors[sector.id],
      myTurn: true,
      marching: army({}),
      canMarch: false,
      onMarching: none,
      onAction: none,
      onClose: none,
    }),
  );
}

describe("explicación de un sector", () => {
  it("un sector oculto dice lo que puede salir en su anillo, y no lo que hay", () => {
    const state = createGame({ seed: 7 });
    const texts = ([1, 2, 3] as const).map((ring) => {
      const hidden = state.sectors.filter((s) => s.ring === ring && !s.revealed);
      const all = hidden.map((sector) => textOf(notesOf(state, sector)));
      expect(new Set(all).size, `anillo ${ring}`).toBe(1);
      return all[0];
    });
    expect(texts[0]).toContain("Guardián de fuerza 3 o 4");
    expect(texts[0]).toContain("un pozo de almas, un filón de azufre, unas ruinas o un osario");
    expect(texts[1]).toContain("Guardián de fuerza 1, 2 o 3");
    expect(texts[1]).toContain("un cráter");
    expect(texts[2]).toContain("Sin guardián");
    expect(texts[2]).toContain("un pozo de almas o un filón de azufre.");
    expect(TILES[3].every(({ guardian }) => guardian === 0)).toBe(true);
  });

  it("cada cosa que hay en el sector tiene su explicación, sin repetir ninguna", () => {
    const state = createGame({ seed: 7 });
    for (const sector of state.sectors) sector.revealed = true;
    const sector = sectorAt(state, 2, 0);
    Object.assign(sector, { terrain: "souls", yield: 3, guardian: 2 });
    expect(notesOf(state, sector).map(({ title }) => title)).toEqual([
      "Pozo de almas",
      "Guardián de fuerza 2",
      "Anillo medio",
    ]);
    place(sector, 1, { imp: 2, hound: 1 });
    Object.assign(sector, { guardian: 0, building: "mine", level: 1 });
    const notes = notesOf(state, sector);
    expect(notes.map(({ title }) => title)).toEqual([
      "Pozo de almas",
      "Mina, nivel I",
      "2 Diablillos y 1 Cerbero",
      "Es de Mammón",
      "Anillo medio",
    ]);
    expect(notes[0].line).toBe("Da 5 almas en cada cosecha.");
    for (const { sectors } of [state, openGame()])
      for (const any of sectors) {
        const icons = notesOf(state, any).map(({ icon }) => icon);
        expect(new Set(icons).size).toBe(icons.length);
      }
  });

  it("dice qué edificios caben mientras no haya ninguno", () => {
    const state = openGame();
    for (const sector of state.sectors.filter(({ home }) => home === null)) {
      const text = textOf(notesOf(state, sector));
      for (const id of BUILDING_IDS)
        expect(text.includes(BUILDING_TEXT[id].name)).toBe(buildingFits(sector, id));
    }
    const ruins = state.sectors.find(({ terrain }) => terrain === "ruins") as Sector;
    expect(textOf(notesOf(state, ruins))).toContain("Altar: su dueño tiene");
    Object.assign(ruins, { owner: 0, building: "portal", level: 1 });
    expect(textOf(notesOf(state, ruins))).not.toContain("Altar");
  });

  it("dice cómo se conquista según quién lo tiene y con qué se defiende", () => {
    const state = openGame();
    const sector = sectorAt(state, 2, 0);
    const claim = () => textOf(notesOf(state, sector));
    expect(claim()).toContain("Sin dueño Es tuyo al entrar");
    place(sector, 0, {});
    expect(claim()).toContain("Es tuyo Hasta que entre otro demonio.");
    place(sector, 1, {});
    expect(claim()).toContain("Está sin defensa");
    Object.assign(sector, { building: "bastion", level: 2 });
    expect(claim()).toContain("Tira 4 dados de Coloso, suma 2 escudos");
    place(sector, 1, { imp: 1 });
    expect(claim()).toContain("matar a todos sus defensores");
    const home = state.sectors.find((s) => s.home === 1) as Sector;
    expect(textOf(notesOf(state, home))).toContain("No se conquista");
  });

  it("con una Tregua no promete que se pueda entrar", () => {
    const state = openGame();
    const sector =
      sectorAt(state, 3, 0).home === null ? sectorAt(state, 3, 0) : sectorAt(state, 3, 1);
    const lines = () => notesOf(state, sector).map(({ line }) => line);
    const wait = "No puedes entrar mientras dure la Tregua.";
    const cases: [string, () => void][] = [
      ["Es tuyo al entrar, sin batalla.", none],
      ["Está sin defensa y es tuyo al entrar.", () => place(sector, 1, {})],
      ["Hasta que entre otro demonio.", () => place(sector, 0, {})],
      ["Es tuyo al entrar.", () => Object.assign(sector, { owner: null, revealed: false })],
    ];
    for (const [free, set] of cases) {
      set();
      state.effects = [];
      expect(lines()).toContain(free);
      expect(lines()).not.toContain(wait);
      state.effects = [{ player: 2, card: "truce", sector: sector.id }];
      const own = sector.owner === 0;
      expect(lines().includes(wait), free).toBe(!own);
      expect(lines().includes(free), free).toBe(own);
    }
  });

  it("cada nivel de un edificio se entiende sin leer el otro, y no habla de «tú»", () => {
    const condition = {
      arena: "vence a otro demonio",
      forge: "En cada ronda",
      portal: "Permite invocar",
      pandemonium: "acción más",
      bastion: "a quien defiende",
    };
    for (const [id, text] of Object.entries(condition))
      for (const effect of BUILDING_TEXT[id as keyof typeof condition].effects)
        expect(effect, id).toContain(text);
    const state = openGame();
    state.players[1].powers = [...POWER_IDS];
    expect(textOf(demonNotes(viewFor(state, 0), 1))).not.toMatch(
      /\b(tienes|robas|vuelves|empiezas|puedes|invocas|tu|tus|tuyo|tuya)\b/i,
    );
  });

  it("el anillo dice si va a girar, también cuando está anclado", () => {
    const state = openGame();
    state.wheel = { ring: 2, spin: 1 };
    const line = (ring: number) => notesOf(state, sectorAt(state, ring, 0)).at(-1)?.line;
    expect(line(2)).toBe(
      "Gira al acabar la ronda, 1 paso a derechas, si nadie puja más por otro giro.",
    );
    expect(line(1)).toBe("Tal como va la rueda, no gira al acabar esta ronda.");
    state.effects = [{ player: 0, card: "anchor", ring: 2 }];
    expect(line(2)).toBe("Tal como va la rueda, no gira al acabar esta ronda.");
    expect(wheelNotes(viewFor(state, 0))[0].title).toBe("El anillo medio no gira");
  });
});

describe("ficha de un demonio", () => {
  it("cuenta lo que se ve de un rival, y nada de lo secreto", () => {
    const state = openGame();
    const rival = state.players[1];
    Object.assign(rival, { souls: 9, dominion: 6, hand: ["gear", "truce"] });
    rival.powers = ["colossi", "oracle"];
    place(state.sectors.find((s) => s.home === 1) as Sector, 1, { colossus: 2 });
    rival.missions = ["lands", "court"];
    const text = textOf(demonNotes(viewFor(state, 0), 1));
    expect(text).toContain("6 de Dominio");
    expect(text).toContain("9 almas");
    expect(text).toContain("Colosos mejores y Oráculo");
    expect(text).toContain("Está mejorado");
    expect(text).toContain("2 cartas en mano");
    expect(text).toContain("2 misiones secretas");
    for (const id of ["gear", "truce"] as const) expect(text).not.toContain(CARD_TEXT[id].name);
    for (const id of ["lands", "court"] as const) expect(text).not.toContain(MISSION_TEXT[id].name);
    rival.hand = ["vortex", "chain"];
    rival.missions = ["wells", "veins"];
    expect(textOf(demonNotes(viewFor(state, 0), 1))).toBe(text);
  });

  it("dice las acciones que tendrá, con su Pandemónium", () => {
    const state = openGame();
    const title = () => demonNotes(viewFor(state, 0), 0)[4].title;
    expect(title()).toBe("3 acciones por turno");
    Object.assign(sectorAt(state, 0, 0), { owner: 0, building: "pandemonium", level: 1 });
    expect(title()).toBe("4 acciones por turno");
  });
});

describe("motivo de un botón apagado", () => {
  const state = openGame();
  state.actionsLeft = 0;
  state.players[0].hand = ["gear", "anchor"];
  const view = viewFor(state, 0);
  const said = (html: string) => html.split("No te quedan acciones.").length - 1;

  it("lo que vale para todos los botones se dice una vez", () => {
    expect(sharedReason(["a", "a"])).toBe("a");
    expect(sharedReason(["a", "b"])).toBeNull();
    expect(sharedReason(["a"])).toBeNull();
    expect(sharedReason([null, null])).toBeNull();
    const props = { view, myTurn: true, onAction: none };
    for (const html of [
      renderToStaticMarkup(createElement(Hand, { ...props, bought: null, onPlay: none })),
      renderToStaticMarkup(createElement(Powers, props)),
      renderToStaticMarkup(createElement(Missions, props)),
    ])
      expect(said(html)).toBe(1);
  });

  it("al construir, el azufre que falta se dice una vez", () => {
    const poor = openGame();
    const sector = poor.sectors.find(({ terrain }) => terrain === "ruins") as Sector;
    place(sector, 0, {});
    const panel = () => panelOf(poor, sector);
    expect(panel()).not.toContain("Te falta azufre.");
    poor.players[0].brimstone = 0;
    expect(panel().split("Te falta azufre.")).toHaveLength(2);
    expect(panel()).not.toContain("title=");
  });

  it("sin acciones, no esconde la marcha gratis de Marcha forzada", () => {
    const tired = openGame();
    tired.actionsLeft = 0;
    const home = tired.sectors.find((s) => s.home === 0) as Sector;
    const panel = () => panelOf(tired, home);
    expect(panel()).toContain("No te quedan acciones.");
    tired.players[0].powers = ["haste"];
    expect(panel()).toContain("Elige qué tropas marchan.");
    expect(panel()).not.toContain("No te quedan acciones.");
    tired.done = ["march"];
    expect(panel()).toContain("No te quedan acciones.");
  });

  it("con la mesa de poderes vacía, no ofrece comprar ni dice que sea gratis", () => {
    const state = openGame();
    state.boons = ["envy"];
    const html = () =>
      renderToStaticMarkup(
        createElement(Powers, { view: viewFor(state, 0), myTurn: true, onAction: none }),
      );
    expect(html()).toContain("Envidia");
    state.table = [];
    state.powerDeck = [];
    expect(html()).toContain("Ya no quedan poderes.");
    expect(html()).not.toContain("Envidia");
  });

  it("fuera de tu turno, comprar un poder no dice lo que le falta a otro", () => {
    const next = endTurn(openGame());
    next.players[next.active].brimstone = 0;
    const html = renderToStaticMarkup(
      createElement(Powers, { view: viewFor(next, 0), myTurn: false, onAction: none }),
    );
    expect(html).toContain("Podrás comprar en tu turno.");
    expect(html).not.toContain("Te falta azufre.");
  });
});
