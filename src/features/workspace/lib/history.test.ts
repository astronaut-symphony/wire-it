import { describe, expect, it } from 'vitest';
import type { Node } from '@xyflow/react';
import { EMPTY, record, redo, undo } from './history';

const node = (x: number, extra: Partial<Node> = {}): Node => ({ id: 'a', position: { x, y: 0 }, data: {}, ...extra });
const snap = (x: number, extra?: Partial<Node>) => ({ nodes: [node(x, extra)], edges: [] });

describe('history', () => {
  it('the first state is a starting point, not a step', () => {
    const h = record(EMPTY, snap(0));
    expect(h.past).toHaveLength(0);
  });

  it('undo and redo walk back and forth', () => {
    let h = record(record(EMPTY, snap(0)), snap(1));
    h = undo(h);
    expect(h.cur?.nodes[0].position.x).toBe(0);
    h = redo(h);
    expect(h.cur?.nodes[0].position.x).toBe(1);
  });

  it('selecting is not a step', () => {
    const h = record(record(EMPTY, snap(0)), snap(0, { selected: true }));
    expect(h.past).toHaveLength(0);
  });

  it('a new edit after undo drops redo', () => {
    let h = undo(record(record(EMPTY, snap(0)), snap(1)));
    h = record(h, snap(2));
    expect(h.future).toHaveLength(0);
    expect(h.past).toHaveLength(1);
  });

  it('nothing to undo or redo leaves it as it is', () => {
    const h = record(EMPTY, snap(0));
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });
});
