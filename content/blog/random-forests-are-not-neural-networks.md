---
title: Random forests and SVMs are not layered networks
date: 2026-12-22
tags: [machine-learning, fundamentals, models]
summary: Layers, neurons and backpropagation belong to neural networks. Other model families learn very differently.
---

It is easy to picture every machine-learning model as a diagram of circles and arrows. That picture is only right for neural networks.

## Random forests

A random forest is an ensemble of decision trees. Each tree is grown on a bootstrap sample of the rows and considers a random subset of features at each split. Predictions are combined by voting or averaging.

- There are no layers and no weights learned by gradient descent.
- Training chooses split thresholds that reduce impurity.
- Variance drops because many decorrelated trees are averaged.

## Support vector machines

A support vector machine looks for the separating boundary with the largest margin. Only the points closest to the boundary, the support vectors, define it. With a kernel it can draw a non-linear boundary without ever building hidden layers.

## What they share with neural networks

All of them fit parameters to data and are judged on data they have not seen. That is why a clean train and test split matters more than the model family.

## Choosing between them

For small tabular data, tree ensembles are often a strong baseline. Neural networks tend to shine with images, audio and text. The honest way to decide is to compare candidates on the same split with the same metric.
