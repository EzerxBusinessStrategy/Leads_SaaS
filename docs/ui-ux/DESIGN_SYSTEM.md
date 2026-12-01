# Design system

The visual direction is premium, minimal, and practical for repetitive commercial work. Use a
neutral default appearance, clear hierarchy, readable type, predictable spacing, accessible
controls, and responsive layouts. Avoid gradients, glass effects, decorative animation, and
oversized cards without product value.

## Tokens and theming

packages/design-system/src/tokens.css contains the initial canvas, surface, text, border, accent,
font, and control-radius variables. Tenant branding must resolve to validated CSS variables. A
theme cannot lower contrast or override security notices and permission boundaries.

Do not hardcode tenant-specific values in business feature components. Keep spacing, typography,
color, and density decisions in shared tokens or component variants.

## Components

packages/ui is the shared accessible React primitive boundary. Its components.json enables the
shadcn/ui generation workflow for this package. It currently contains a small Button using Radix
Slot and a cn helper for Tailwind class merging. Add components when real screens need them; do not
generate a speculative component library.

## Interaction rules

- Maintain keyboard focus and semantic HTML.
- Label form controls and expose errors programmatically.
- Support narrow layouts and useful loading, empty, and error states.
- Keep dense data tables readable and preserve important actions on mobile.
- Use motion only when it clarifies state and respects reduced-motion preferences.

The supplied UI/UX design specification was not available. This neutral baseline is a proposal and
must be checked against that document when it is provided.
