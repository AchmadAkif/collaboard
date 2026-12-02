# Collaboard

A real-time collaborative whiteboard where people draw freeform, arrange shapes, and connect ideas together via shareable links.

## Language

**Board**:
A persistent, link-accessible collaborative canvas containing **Strokes**, **Shapes**, and **Connectors**.
_Avoid_: Room, session, document, workspace

**Participant**:
A person currently connected to a **Board**, represented by a guest display name and a live cursor.
_Avoid_: User, client, collaborator, member

**Stroke**:
A freeform hand-drawn mark placed on a **Board**.
_Avoid_: Path, scribble, drawing

**Shape**:
A geometric figure on a **Board** that can hold an optional text label and serve as an anchor for **Connectors**.
_Avoid_: Node, box, block

**Connector**:
A customizable arrow on a **Board** that either binds to one or two **Shapes**—moving automatically when they move—or floats freely.
_Avoid_: Edge, link, line
