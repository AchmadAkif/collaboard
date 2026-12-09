import { useState, useRef, useEffect } from "react";
import { Button, Input } from "./ui";
import { Link } from "lucide-react";
import { toast } from "sonner";

interface CanvasCustomHeaderProps {
  title: string;
  handleTitleChange: (e: string) => void;
  handleCommitTitle: () => void;
}

export default function CanvasCustomHeader({
  title,
  handleTitleChange,
  handleCommitTitle,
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
      <Button onClick={handleCopyLink}>
        {isLinkCopied ? (
          "Link Copied!"
        ) : (
          <>
            <Link />
            Copy Link
          </>
        )}
      </Button>
    </div>
  );
}
