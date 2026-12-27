---
title: How a neural network learns, one pass at a time
date: 2026-12-20
tags: [neural-networks, deep-learning, fundamentals]
summary: A forward pass makes a prediction, a backward pass assigns blame. Here is the whole loop with the actual formulas.
---

A small neural network is a stack of simple functions. Learning is nothing more than repeating two passes and nudging numbers.

## The forward pass

Each layer computes a weighted sum of its inputs and applies a non-linear activation:

```
h = tanh(W1 · x + b1)
y = sigmoid(W2 · h + b2)
```

The non-linearity matters. Without it, any number of layers collapses into a single linear map.

## Measuring the error

We compare the prediction `y` with the target `t` using a loss. For one output and a squared error:

```
L = 1/2 · (y − t)²
```

## The backward pass

Backpropagation is the chain rule applied layer by layer, starting at the loss and moving toward the input. At the output, `dL/dy = y − t`. That signal is multiplied by the local derivative of each operation on the way back, which gives a gradient for every weight.

### Why gradients per weight

A weight's gradient says how much the loss would change if that weight changed a little. It is the credit assignment: which connection contributed to the error, and by how much.

## The update

Gradient descent moves each weight a small step against its gradient:

```
w ← w − η · dL/dw
```

`η` is the learning rate. Too large and training diverges; too small and it crawls.

## Try it

The *Neural Lab* section of this portfolio runs a tiny real network in your browser. Switch between forward propagation and backpropagation to see the activations and the gradient magnitudes on each connection. Nothing there is animated by hand: the numbers come from the same formulas shown above.
