# Project Brief

## Purpose

- Public website and back-office of ALPE, a parents' association in Plaisance du Touch, replacing its WordPress site.
- Built to become the association's management tool, so NocoDB can be switched off at launch.

## Users

Roles and their rights: "Rôles" in `docs/architecture.md`. Screens per role: `docs/arborescence-ecrans.md`.

## Domain language

| Term | Meaning |
| --- | --- |
| Année scolaire | the pivot of all management data: memberships, mandates and elections attach to it |
| Famille | the unit that joins the association, grouping its responsables and children |
| Responsable | a parent or guardian in a family; may be linked to a login account |
| Enfant | a school and a level only, never an identity |
| Mandat | a role held for one school year; some rights derive from it |
| Établissement | a school, shared by the public site and the management side |
| Action | a recurring activity such as the bourse aux vêtements or the forum des métiers |

## Business rules

- Management rules: `docs/regles-metier-workflows.md`. Entities and retention periods: `docs/modele-donnees.md`.

## Out of scope

- Payment: HelloAsso collects, no banking data reaches the site.
- WhatsApp logic: the site stores the data and exposes it by API, external workflows keep the rules.
- A content import feature: WordPress and NocoDB data are migrated by one-off scripts or through MCP.
