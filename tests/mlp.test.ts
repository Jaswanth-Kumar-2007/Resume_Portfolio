import { describe, expect, it } from "vitest";
import { backward, createNet, forward, loss, step } from "../src/nn/mlp";

const x = [0.9, -0.4, 0.6];
const t = [1, 0];

describe("mlp", () => {
  it("forward pass has the right shape and sigmoid outputs in (0,1)", () => {
    const net = createNet([3, 5, 4, 2]);
    const { a } = forward(net, x);
    expect(a.map((l) => l.length)).toEqual([3, 5, 4, 2]);
    expect(a[3]!.every((v) => v > 0 && v < 1)).toBe(true);
    expect(a[1]!.every((v) => v >= -1 && v <= 1)).toBe(true);
  });

  it("is deterministic for a seed", () => {
    expect(createNet([3, 5, 4, 2], 3).W).toEqual(createNet([3, 5, 4, 2], 3).W);
  });

  it("backprop gradients match numerical gradients", () => {
    const net = createNet([3, 5, 4, 2]);
    const g = backward(net, forward(net, x), t);
    const eps = 1e-5;
    for (const [l, j, i] of [[0, 0, 0], [0, 4, 2], [1, 2, 3], [2, 1, 0]] as const) {
      const w = net.W[l]![j]![i]!;
      net.W[l]![j]![i] = w + eps;
      const up = loss(forward(net, x).a[3]!, t);
      net.W[l]![j]![i] = w - eps;
      const down = loss(forward(net, x).a[3]!, t);
      net.W[l]![j]![i] = w;
      expect(g.dW[l]![j]![i]!).toBeCloseTo((up - down) / (2 * eps), 6);
    }
  });

  it("gradient steps reduce the loss", () => {
    const net = createNet([3, 5, 4, 2]);
    const before = loss(forward(net, x).a[3]!, t);
    for (let k = 0; k < 40; k++) step(net, backward(net, forward(net, x), t), 0.5);
    expect(loss(forward(net, x).a[3]!, t)).toBeLessThan(before * 0.5);
  });
});
