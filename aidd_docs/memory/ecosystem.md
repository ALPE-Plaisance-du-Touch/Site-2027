# Ecosystem

```mermaid
flowchart LR
  Agent([Agent])
  Vcs["GitHub · vcs.md"]
  Ds["Claude artifact: ALPE Design System"]
  Mockups["Claude artifact: ALPE Site 2027 — Maquettes"]
  Copy["design-system/"]
  Coolify["Coolify OVPS: dev-j"]

  Agent -- cli --> Vcs
  Agent -- "Artifact tool" --> Ds
  Agent -- "Artifact tool" --> Mockups
  Agent -- "coolify-ovps MCP" --> Coolify
  Vcs -- "webhook on push" --> Coolify
  Ds -- "manual resync" --> Copy
```

## Services

- Design system: https://claude.ai/artifact/AQ1a1gAXBn9T5ayb2YLsjK, private to its owner. Change it there, then resync the copy.
- Mock-ups: https://claude.ai/artifact/8f7ih11S64tBi3mn11aMjD. They embed an older design system: for colours, the tokens win.
- Coolify: project ALPE, application `site-dev-j`, described in `docs/deploiement.md`. It is Julien's own server and also runs unrelated services: touch the ALPE project only.
- Umami: the audience measurement, a container of each environment; its dashboard is `https://stats.dev-j.site.alpe-plaisance.org` on dev-j, its account Julien's. Setup in `docs/deploiement.md`, « Mesure d'audience ».
