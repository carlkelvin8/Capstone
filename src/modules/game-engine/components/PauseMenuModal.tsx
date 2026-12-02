"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

interface PauseMenuModalProps {
  open: boolean;
  showTouchControls: boolean;
  onToggleTouchControls: (next: boolean) => void;
  onResume: () => void;
  onExitWorld: () => void;
}

export function PauseMenuModal({
  open,
  showTouchControls,
  onToggleTouchControls,
  onResume,
  onExitWorld,
}: PauseMenuModalProps) {
  const [showSettings, setShowSettings] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setShowSettings(false);
          onResume();
        }
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Game Paused</DialogTitle>
          <DialogDescription>
            {showSettings
              ? "Adjust input preferences."
              : "Your progress is saved automatically."}
          </DialogDescription>
        </DialogHeader>

        {showSettings ? (
          <div className="space-y-4">
            <label className="flex items-center justify-between rounded-md border p-3 text-sm cursor-pointer">
              <span>Show Tablet Touch Controls</span>
              <input
                type="checkbox"
                checked={showTouchControls}
                onChange={(e) => onToggleTouchControls(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setShowSettings(false)}
            >
              Back
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Button onClick={onResume}>Resume</Button>
            <Button variant="outline" onClick={() => setShowSettings(true)}>
              Settings
            </Button>
            <Button variant="destructive" onClick={onExitWorld}>
              Exit World
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
