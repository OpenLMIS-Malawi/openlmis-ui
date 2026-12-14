# Changelog

All notable changes to OpenLMIS UI are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Use the Malawi OpenLMIS name, coat of arms and teal theme by default. Keep the OpenLMIS tab icon.
- Show Malawi OpenLMIS above the sign-in and password recovery cards, with the coat of arms beside the form or above it on phones.
- Offer English only in the Malawi UI and hide the language switcher.
- Retire CCE Inventory, Equipment Catalog, One Network Integration and Unpack Kit. Hide Create Orders when its feature flag is off.
- Use Malawi reporting endpoints for LMIS Forms, stock summaries, physical inventories, orders, pick and pack lists, and proofs of delivery.

### Added

- Add Contact Support to the sidebar and command palette, with a configurable service desk URL.
- Add View Health Centre Orders and support the formats and filters defined by Malawi report templates.
- Add DHIS2 Integration for users with the Manage DHIS2 Integration right.
- Add a Lockouts tab under Users for reviewing and unlocking accounts.
