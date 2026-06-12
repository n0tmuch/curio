// Three-tier hint system (nudge -> direction -> exact), tracked per node.
// The target is always the next actionable-but-unsolved step in the graph.

export class HintSystem {
  constructor(def) {
    this.def = def;
    this.tierUsed = new Map(); // nodeId -> highest tier shown (0..2)
    this.used = 0; // total hint requests this box
  }

  /** The node the player should be hinted toward right now. */
  target(graph) {
    const avail = graph.availableNodes();
    // Prefer mechanisms/combines (they carry authored hints), then anything.
    return (
      avail.find((n) => (n.type === 'mechanism' || n.type === 'combine') && n.hints) ??
      avail[0] ??
      null
    );
  }

  /** Request the next hint. Escalates tier per node. Returns {node, tier, text} or null. */
  next(graph) {
    const node = this.target(graph);
    if (!node) return null;
    this.used += 1;
    if (!node.hints) {
      return { node, tier: 0, text: genericHint(node) };
    }
    const prev = this.tierUsed.has(node.id) ? this.tierUsed.get(node.id) : -1;
    const tier = Math.min(prev + 1, 2);
    this.tierUsed.set(node.id, tier);
    return { node, tier, text: node.hints[tier] };
  }
}

function genericHint(node) {
  if (node.type === 'clue') return 'Something on this box rewards a closer look.';
  if (node.type === 'item') return 'Something here can be taken.';
  return 'One of the mechanisms is ready to yield.';
}
