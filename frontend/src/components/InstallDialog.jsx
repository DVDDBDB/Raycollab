import { Share, PlusSquare, Download, CheckCircle2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePrefs } from "@/context/PrefsContext";
import { Mark } from "@/components/common";

export function InstallDialog({ open, onOpenChange }) {
  const { canInstall, installed, promptInstall, isIOS } = usePrefs();
  const install = async () => {
    const r = await promptInstall();
    if (r === "accepted") { toast.success("RayCollab is being added to your device"); onOpenChange(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="install-dialog">
        <DialogHeader>
          <div className="flex items-center gap-3"><Mark className="h-10 w-11" /><DialogTitle className="font-display text-2xl">Get the RayCollab app</DialogTitle></div>
          <DialogDescription>Install RayCollab on iOS, Android or desktop. It works offline for your matches and messages, and opens full-screen like a native app.</DialogDescription>
        </DialogHeader>
        {installed ? (
          <p className="flex items-center gap-2 text-sm text-emerald-500" data-testid="install-installed"><CheckCircle2 className="h-4 w-4" />Already installed on this device.</p>
        ) : canInstall ? (
          <Button className="btn-glow rounded-full w-full" onClick={install} data-testid="install-now-btn"><Download className="h-4 w-4" />Install now</Button>
        ) : isIOS ? (
          <ol className="text-sm space-y-3 text-foreground/90" data-testid="install-ios-steps">
            <li className="flex gap-3"><Share className="h-5 w-5 text-brand shrink-0" />1. Tap the <b>Share</b> button in Safari.</li>
            <li className="flex gap-3"><PlusSquare className="h-5 w-5 text-brand shrink-0" />2. Choose <b>Add to Home Screen</b>.</li>
            <li className="flex gap-3"><Smartphone className="h-5 w-5 text-brand shrink-0" />3. Tap <b>Add</b>. RayCollab appears with your other apps.</li>
          </ol>
        ) : (
          <ol className="text-sm space-y-3 text-foreground/90" data-testid="install-generic-steps">
            <li className="flex gap-3"><Download className="h-5 w-5 text-brand shrink-0" />1. Open the browser menu (⋮ or the install icon in the address bar).</li>
            <li className="flex gap-3"><PlusSquare className="h-5 w-5 text-brand shrink-0" />2. Choose <b>Install app</b> or <b>Add to Home screen</b>.</li>
            <li className="flex gap-3"><Smartphone className="h-5 w-5 text-brand shrink-0" />3. Launch RayCollab from your home screen.</li>
          </ol>
        )}
        <p className="text-xs text-muted-foreground">Native App Store and Google Play listings use the same account — your data stays in sync.</p>
      </DialogContent>
    </Dialog>
  );
}
