import { useState, useRef, useEffect } from "react";
import { Button, Input } from "./ui";
import { Link, Wifi, WifiSync } from "lucide-react";
import { toast } from "sonner";
import { ParticipantsIndicator } from "./ParticipantsIndicator";

import type { ConnectionState } from "@/sync/deriveConnectionState";
import type { ActiveParticipant } from "@/sync/participantAwareness";
import type { ParticipantIdentity } from "@/sync/participantIdentity";

interface CanvasCustomHeaderProps {
  connectionState: ConnectionState;
  title: string;
  participants: ActiveParticipant[];
  participantIdentity: ParticipantIdentity;
  handleTitleChange: (e: string) => void;
  handleCommitTitle: () => void;
  handleParticipantNameChange: (nextName: string) => void;
}

export default function CanvasCustomHeader({
  connectionState,
  title,
  participants,
  participantIdentity,
  handleTitleChange,
  handleCommitTitle,
  handleParticipantNameChange,
}: CanvasCustomHeaderProps) {
  const [isLinkCopied, setIsLinkCopied] = useState<boolean>(false);

  const COPY_FEEDBACK_MS = 3_000;
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setIsLinkCopied(true);

      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setIsLinkCopied(false);
      }, COPY_FEEDBACK_MS);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span
        role="status"
        aria-live="polite"
        className="flex items-center gap-1.5 text-xs text-muted-foreground"
      >
        {connectionState === "connected" ? (
          <Wifi className="h-4 w-4 text-green-500" aria-hidden="true" />
        ) : (
          <WifiSync className="h-4 w-4 text-amber-500" aria-hidden="true" />
        )}
        <span className="capitalize">{connectionState}</span>
      </span>
      <Input
        variant="ghost"
        inputSize="sm"
        aria-label="Board title"
        value={title}
        onChange={e => handleTitleChange(e.target.value)}
        onBlur={handleCommitTitle}
        onKeyDown={e => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="w-56 font-medium"
      />
      <ParticipantsIndicator
        participants={participants}
        selfIdentity={participantIdentity}
        onParticipantNameChange={handleParticipantNameChange}
      />
      <Button onClick={handleCopyLink}>
        {isLinkCopied ? (
          "Link Copied!"
        ) : (
          <>
            <Link />
            Share
          </>
        )}
      </Button>
    </div>
  );
}
