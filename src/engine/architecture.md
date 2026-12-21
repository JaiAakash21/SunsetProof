# Verification Engine Architecture

```mermaid
flowchart TD
    A[ReadinessInput] --> B[Explicit UTC evaluation validation]
    A --> C[ADF parser and normalizer]
    C --> D[Contract section extraction]
    C --> E[Full normalized document]
    D --> F[SHA-256 contractHash]
    E --> G[SHA-256 fullDocumentHash]
    B --> H[Evidence and source binding checks]
    F --> H
    G --> H
    A --> H
    H --> I[Structured blockers and warnings]
    I --> J{Mandatory inventory passes?}
    J -->|No| K[BLOCKED]
    J -->|Yes| L{Qualifying telemetry?}
    L -->|No| M[REGISTRY_COMPLETE]
    L -->|Yes| N[RETIREMENT_REVIEW_READY]
```
