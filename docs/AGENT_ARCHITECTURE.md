# Workflow orchestration

```mermaid
flowchart TD
  Schedule --> Discovery["BullMQ discovery"]
  Discovery --> Normalize --> Store["Deduplicate and store"]
  Store --> Assess["Qualification and risk rules"]
  Assess --> Prepare["Draft assembly"]
  Prepare --> Review["Candidate review"]
  Review --> Simulate["Demo transition"]
  Review --> Send["Gmail send claim"]
  Send --> Verify["Check Gmail metadata"]
  Verify --> Track["Application history"]
  Assess --> Practice["Local or opted-in AI practice"]
```

Discovery can use the two fixed public board endpoints and persist only workspace jobs and run outcomes. Qualification and risk checks use local workspace data. Draft preparation has no provider access. The send route requires a signed-in owner and a separate approved state, and never runs from the worker. OpenAI receives job title and bounded evidence excerpts only. It has no tools and cannot update application state.

The system is a set of typed services coordinated by Express and BullMQ. An autonomous multi-agent runtime, general-purpose tool use, cost accounting, and full agent replay remain pending. Discovery runs and application events are the implemented history.
