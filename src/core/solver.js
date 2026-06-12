// Automated prover for puzzle-graph definitions. Validates structure, then
// walks the graph (worst-case hoarder order: pick up everything before acting)
// proving it completable with no dead ends, full node coverage, inventory
// within slot limits, and every clue discoverable before it is needed.
//
// Graph schema:
//   { id, title, goal, story: {title, text}, nodes: [...] }
// Node:
//   { id, type: 'clue'|'item'|'combine'|'mechanism', requires: [ids],
//     name, desc,
//     kind (mechanism): 'alignment'|'dial'|'slide'|'apply'|'open',
//     code + codeClues (dial), item (apply/open consumes), from [a,b] (combine),
//     hints: [nudge, direction, exact] (mechanism + combine nodes) }

import { PuzzleGraph } from './puzzleGraph.js';

const MECH_KINDS = new Set(['alignment', 'dial', 'slide', 'apply', 'open']);

export function validate(def) {
  const errors = [];
  const ids = new Set();
  const err = (m) => errors.push(`[${def.id}] ${m}`);

  for (const n of def.nodes) {
    if (ids.has(n.id)) err(`duplicate node id: ${n.id}`);
    ids.add(n.id);
  }
  const byId = new Map(def.nodes.map((n) => [n.id, n]));
  if (!byId.has(def.goal)) err(`goal node missing: ${def.goal}`);

  for (const n of def.nodes) {
    for (const r of n.requires ?? []) {
      if (!byId.has(r)) err(`${n.id} requires unknown node: ${r}`);
    }
    if (!['clue', 'item', 'combine', 'mechanism'].includes(n.type)) {
      err(`${n.id} has unknown type: ${n.type}`);
    }
    if (n.type === 'mechanism') {
      if (!MECH_KINDS.has(n.kind)) err(`${n.id} has unknown mechanism kind: ${n.kind}`);
      if (n.kind === 'dial') {
        if (!Array.isArray(n.code) || n.code.length === 0) err(`dial ${n.id} has no code`);
        if (!Array.isArray(n.codeClues) || n.codeClues.length === 0) {
          err(`dial ${n.id} has no codeClues — its code must derive from clues`);
        } else {
          for (const c of n.codeClues) {
            if (byId.get(c)?.type !== 'clue') err(`dial ${n.id} codeClue ${c} is not a clue`);
            if (!(n.requires ?? []).includes(c)) {
              err(`dial ${n.id} codeClue ${c} must be in requires (clue before need)`);
            }
          }
        }
      }
      if (n.item) {
        if (!(n.requires ?? []).includes(n.item)) err(`${n.id} consumes ${n.item} but does not require it`);
        const t = byId.get(n.item)?.type;
        if (t !== 'item' && t !== 'combine') err(`${n.id}.item ${n.item} is not an item/combine`);
      }
    }
    if (n.type === 'combine') {
      if (!Array.isArray(n.from) || n.from.length !== 2) err(`combine ${n.id} must have exactly 2 inputs`);
      for (const f of n.from ?? []) {
        const t = byId.get(f)?.type;
        if (t !== 'item' && t !== 'combine') err(`combine ${n.id} input ${f} is not an item/combine`);
        if (!(n.requires ?? []).includes(f)) err(`combine ${n.id} input ${f} must be in requires`);
      }
    }
    if (n.type === 'mechanism' || n.type === 'combine') {
      if (!Array.isArray(n.hints) || n.hints.length !== 3 || n.hints.some((h) => !h?.trim())) {
        err(`${n.id} needs exactly 3 non-empty hints (nudge, direction, exact)`);
      }
    }
  }

  // Each item consumed by at most one node, and a consumable item must not be
  // required by any node other than its consumer (order-dependent dead end).
  const consumers = new Map();
  for (const n of def.nodes) {
    const eats = n.type === 'combine' ? n.from ?? [] : n.item ? [n.item] : [];
    for (const e of eats) {
      if (consumers.has(e)) err(`item ${e} consumed by both ${consumers.get(e)} and ${n.id}`);
      consumers.set(e, n.id);
    }
  }
  for (const n of def.nodes) {
    for (const r of n.requires ?? []) {
      if (consumers.has(r) && consumers.get(r) !== n.id) {
        err(`${n.id} requires ${r}, which ${consumers.get(r)} consumes — order-dependent dead end`);
      }
    }
  }

  // Cycle check (DAG over requires).
  const state = new Map();
  const visit = (id, path) => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'visiting') {
      err(`dependency cycle: ${[...path, id].join(' -> ')}`);
      return;
    }
    state.set(id, 'visiting');
    for (const r of byId.get(id)?.requires ?? []) visit(r, [...path, id]);
    state.set(id, 'done');
  };
  for (const n of def.nodes) visit(n.id, []);

  // Step count and required mechanism mix.
  if (def.nodes.length < 8 || def.nodes.length > 12) {
    err(`graph has ${def.nodes.length} steps; spec requires 8-12`);
  }
  const kinds = def.nodes.filter((n) => n.type === 'mechanism').map((n) => n.kind);
  if (!kinds.includes('alignment')) err('no alignment mechanism');
  if (!kinds.includes('dial')) err('no dial/code mechanism');
  if (!kinds.includes('slide')) err('no sliding-panel mechanism');
  if (!def.nodes.some((n) => n.type === 'combine')) err('no item-combine step');

  return errors;
}

/** Walk the graph as a worst-case hoarder; prove completion with no dead ends. */
export function solve(def, { slots = 6 } = {}) {
  const errors = validate(def);
  if (errors.length) return { ok: false, errors, order: [] };

  const g = new PuzzleGraph(def, { slots });
  const order = [];
  let maxHeld = 0;
  let guard = def.nodes.length * 4;

  while (g.done.size < def.nodes.length && guard-- > 0) {
    // Hoard first: take every available item and clue before acting.
    let grabbed = true;
    while (grabbed) {
      grabbed = false;
      for (const n of g.availableNodes()) {
        if (n.type === 'item' || n.type === 'clue') {
          const r = g.do(n.id);
          if (!r.ok) {
            errors.push(`[${def.id}] could not take ${n.id}: ${r.reason}`);
            return { ok: false, errors, order };
          }
          order.push(n.id);
          grabbed = true;
        }
      }
      maxHeld = Math.max(maxHeld, g.held.size);
    }

    if (g.done.size === def.nodes.length) break;

    // Then act on exactly one combine/mechanism and re-hoard.
    const next = g.availableNodes().find((n) => n.type === 'combine' || n.type === 'mechanism');
    if (!next) {
      const blocked = def.nodes.filter((n) => !g.done.has(n.id)).map((n) => n.id);
      errors.push(`[${def.id}] dead end — no available action; blocked: ${blocked.join(', ')}`);
      return { ok: false, errors, order };
    }
    g.do(next.id);
    order.push(next.id);
  }

  if (g.done.size < def.nodes.length) {
    errors.push(`[${def.id}] walk did not cover all nodes (guard exhausted)`);
  }
  if (!g.complete) errors.push(`[${def.id}] goal ${def.goal} never reached`);
  if (maxHeld > slots) errors.push(`[${def.id}] inventory overflow: needed ${maxHeld} of ${slots} slots`);

  // Clue-before-need, proven on the actual walk order.
  const pos = new Map(order.map((id, i) => [id, i]));
  for (const n of def.nodes) {
    if (n.type === 'mechanism' && n.kind === 'dial') {
      for (const c of n.codeClues) {
        if (pos.get(c) > pos.get(n.id)) {
          errors.push(`[${def.id}] clue ${c} discovered after dial ${n.id} was solved`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, order, steps: order.length, maxHeld };
}
