# ADR-002: modular monolith for the API

- Status: Accepted for the foundation
- Date: 2026-11-27

## Context

The proposed system has several related platform, commercial, and customization domains. No
measured scale or independent deployment need justifies distributed services at the foundation
stage.

## Decision

Use one NestJS API organized into explicit domain modules and one separately deployed worker.
Domain services own their business rules and persistence boundaries. Cross-domain calls use public
interfaces and explicit job or event contracts.

## Consequences

The first implementation has simpler local development, transactions, and operations. Module
boundaries must remain explicit so a future measured need can justify extraction. Kubernetes,
Kafka, and initial microservices are excluded.
