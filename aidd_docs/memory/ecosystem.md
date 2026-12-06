# Ecosystem

```mermaid
flowchart LR
  Agent([Agent])
  Vcs["GitHub · vcs.md"]
  Ds["Claude artifact: ALPE Design System"]
  Mockups["Claude artifact: ALPE Site 2027 — Maquettes"]
  Copy["design-system/"]

  Agent -- cli --> Vcs
  Agent -- "Artifact tool" --> Ds
  Agent -- "Artifact tool" --> Mockups
  Ds -- "manual resync" --> Copy
```

## Services

- Design system: https://claude.ai/artifact/AQ1a1gAXBn9T5ayb2YLsjK, private to its owner. Change it there, then resync the copy.
- Mock-ups: https://claude.ai/artifact/8f7ih11S64tBi3mn11aMjD. They embed an older design system: for colours, the tokens win.
