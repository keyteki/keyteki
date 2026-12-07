# Keyteki Documentation

This folder contains technical documentation for implementing cards and understanding the Keyteki game engine.

## Getting Started

-   [Local Development](local-development.md) - Setting up your development environment - only necessary for UI, server, or database changes
-   [Implementing Cards](implementing-cards.md) - General card implementation guidelines
-   [Testing Cards](testing-cards.md) - How to write tests for cards
-   [Card Messages](card-messages.md) - How to format game log messages
-   [Adding a New Set](new-sets.md) - Scaffolding required to register a new KeyForge set
-   [Deck Records](deck-records.md) - How each deck's Keyteki record is stored, calculated and shown
-   [User Stats](user-stats.md) - How each player's monthly stats are calculated, cached and shown
-   [Site Design](design.md) - The site's look, tokens and shared components, for anyone changing a page in `client/`
-   [Redesign Plan](redesign-plan.md) - Phases and checklist for porting throneteki's redesign

## Game Engine References

-   [Card Abilities](card-abilities.md) - Complete reference for ability types (`play`, `reap`, `fight`, `destroyed`, etc.)
-   [Card Properties](card-properties.md) - Auto-handled properties (Power, Armor, Aember Bonus, Enhancements)
-   [Game Actions](game-actions.md) - All `ability.actions.*` methods with examples
-   [Keywords](keywords.md) - Keywords handled automatically by the engine (Taunt, Elusive, etc.)
