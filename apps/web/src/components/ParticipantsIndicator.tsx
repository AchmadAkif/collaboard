import { useCallback, useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { Button, Input } from "./ui";
import type { ActiveParticipant } from "@/sync/participantAwareness";
import type { ParticipantIdentity } from "@/sync/participantIdentity";

interface ParticipantsIndicatorProps {
  participants: ActiveParticipant[];
  selfIdentity: ParticipantIdentity;
  onParticipantNameChange: (nextName: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

const MAX_VISIBLE_AVATARS = 3;

export function ParticipantsIndicator({
  participants,
  selfIdentity,
  onParticipantNameChange,
}: ParticipantsIndicatorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draftName, setDraftName] = useState(selfIdentity.name);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const skipNextCommitRef = useRef(false);

  useEffect(() => {
    setDraftName(selfIdentity.name);
  }, [selfIdentity.name]);

  /**
   * Mirrors Excalidraw's internal `getClientColor` hashing algorithm.
   *
   * Excalidraw ignores `collaborator.color` when rendering remote cursors and
   * selection highlights, and instead derives a pastel HSL color deterministically
   * from `collaborator.id || socketId`. Using the same hash here keeps each
   * Participant's header avatar color aligned with their canvas cursor and
   * selection outline.
   */
  const getExcalidrawClientColor = (id: string): string => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = (hash << 5) - hash + id.charCodeAt(i);
    }
    const hue = (Math.abs(hash) % 37) * 10;
    return `hsl(${hue}, 100%, 83%)`;
  };

  const commitName = useCallback(() => {
    if (skipNextCommitRef.current) {
      skipNextCommitRef.current = false;
      return;
    }
    const trimmed = draftName.trim();
    if (trimmed.length === 0) {
      setDraftName(selfIdentity.name);
      return;
    }
    if (trimmed !== selfIdentity.name) {
      onParticipantNameChange(trimmed);
    } else {
      setDraftName(trimmed);
    }
  }, [draftName, selfIdentity.name, onParticipantNameChange]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        commitName();
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, commitName]);

  const visibleAvatars = participants.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = Math.max(0, participants.length - MAX_VISIBLE_AVATARS);

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label="Active participants"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => setIsOpen(open => !open)}
        className="flex items-center gap-1.5 px-2"
      >
        <div className="flex -space-x-1.5" aria-hidden="true">
          {visibleAvatars.map(participant => (
            <span
              key={participant.id}
              className="flex h-5 w-5 items-center justify-center rounded-full border border-background text-[10px] font-semibold text-slate-900"
              style={{
                backgroundColor: getExcalidrawClientColor(
                  String(participant.id)
                ),
              }}
              title={participant.name}
            >
              {getInitials(participant.name)}
            </span>
          ))}
          {overflowCount > 0 && (
            <span className="flex h-5 w-5 items-center justify-center rounded-full border border-background bg-muted text-[10px] font-medium text-muted-foreground">
              +{overflowCount}
            </span>
          )}
        </div>
        <Users
          className="h-3.5 w-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        <span data-testid="participant-count" className="text-xs font-medium">
          {participants.length}
        </span>
      </Button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Active participants panel"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border bg-background p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Participants ({participants.length})</span>
          </div>

          <ul aria-label="Active participants list" className="space-y-1.5">
            {participants.map(participant => (
              <li
                key={participant.id}
                className="flex items-center gap-2 text-sm"
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-slate-900"
                  style={{
                    backgroundColor: getExcalidrawClientColor(
                      String(participant.id)
                    ),
                  }}
                  aria-hidden="true"
                >
                  {getInitials(participant.name)}
                </span>

                {participant.isSelf ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <Input
                      variant="ghost"
                      inputSize="sm"
                      aria-label="Your display name"
                      value={draftName}
                      onChange={e => setDraftName(e.target.value)}
                      onBlur={commitName}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          e.stopPropagation();
                          skipNextCommitRef.current = true;
                          setDraftName(selfIdentity.name);
                          e.currentTarget.blur();
                        }
                      }}
                      className="h-7 min-w-0 flex-1 px-1.5 text-sm font-medium"
                    />
                    <span className="shrink-0 text-xs text-muted-foreground">
                      (you)
                    </span>
                  </div>
                ) : (
                  <span className="truncate font-medium">
                    {participant.name}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
