import { useState } from "react";
import type { AppInfo, Runtime } from "@shared/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { firstInstalled, FULL_ACCESS } from "@/lib/runtimes";
import { AgentPicker } from "./agents";
import { createNote, OwnerForm, useOwnerDraft } from "./owner-form";

export function NewOwner({
  open,
  onOpenChange,
  info,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  info: AppInfo | null;
  onCreated: (home: string) => void;
}) {
  const [chosen, setChosen] = useState<Runtime | null>(null);
  const runtime = chosen ?? firstInstalled(info);
  const draft = useOwnerDraft("seo");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100vh-3rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>New owner</DialogTitle>
          <DialogDescription>{createNote(info, runtime)}</DialogDescription>
        </DialogHeader>
        <OwnerForm id="new-owner" draft={draft} onSubmit={() => void draft.create(info, runtime, onCreated)} />
        <div>
          <AgentPicker info={info} value={runtime} onChange={setChosen} />
          <p className="mt-2 text-xs text-muted-foreground">{FULL_ACCESS}</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="new-owner" disabled={!draft.ready}>
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
