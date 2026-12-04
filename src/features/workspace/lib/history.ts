import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { Edge, Node } from '@xyflow/react';
import { slim } from '@/features/projects/model';

export type Snap = { nodes: Node[]; edges: Edge[] };
export type Hist = { past: Snap[]; cur?: Snap; key: string; future: Snap[] };

const LIMIT = 100;
export const EMPTY: Hist = { past: [], key: '', future: [] };
// slim leaves out selection and drag state, so selecting something is not an undo step
const keyOf = (s: Snap) => JSON.stringify(slim(s.nodes, s.edges));

/** The diagram changed to `s`: the state it replaces becomes an undo step, and redo is gone. */
export function record(h: Hist, s: Snap): Hist {
  const key = keyOf(s);
  if (key === h.key) return h;
  if (!h.cur) return { ...EMPTY, cur: s, key };
  return { past: [...h.past, h.cur].slice(-LIMIT), cur: s, key, future: [] };
}

export function undo(h: Hist): Hist {
  const prev = h.past[h.past.length - 1];
  if (!prev || !h.cur) return h;
  return { past: h.past.slice(0, -1), cur: prev, key: keyOf(prev), future: [h.cur, ...h.future] };
}

export function redo(h: Hist): Hist {
  const next = h.future[0];
  if (!next || !h.cur) return h;
  return { past: [...h.past, h.cur], cur: next, key: keyOf(next), future: h.future.slice(1) };
}

/**
 * Undo / redo for the canvas. It watches nodes and edges instead of hooking every place that changes them; edits that
 * land within 300 ms (a drag, a wire bend, the junction clean-up after a delete) become one step. History is per open
 * project and lives in memory only.
 */
export function useHistory(nodes: Node[], edges: Edge[], setNodes: (n: Node[]) => void, setEdges: (e: Edge[]) => void, activeId: string) {
  const h = useRef(EMPTY);
  const project = useRef(activeId);
  const latest = useRef<Snap>({ nodes, edges });
  latest.current = { nodes, edges };
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [, bump] = useReducer((n: number) => n + 1, 0);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = record(h.current, latest.current);
    if (next !== h.current) {
      h.current = next;
      bump();
    }
  }, []);

  useEffect(() => {
    if (project.current !== activeId) {
      project.current = activeId;
      clearTimeout(timer.current);
      h.current = EMPTY; // another project: undo must not cross over
      bump();
    }
    if (!h.current.cur) return flush(); // first state of a project is the starting point, not a step
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 300);
    return () => clearTimeout(timer.current);
  }, [nodes, edges, activeId, flush]);

  const go = (move: (h: Hist) => Hist) => {
    flush();
    const next = move(h.current);
    if (next === h.current || !next.cur) return;
    h.current = next;
    setNodes(next.cur.nodes);
    setEdges(next.cur.edges);
    bump();
  };

  return { undo: () => go(undo), redo: () => go(redo), canUndo: h.current.past.length > 0, canRedo: h.current.future.length > 0 };
}
