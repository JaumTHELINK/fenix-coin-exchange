import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const cameraError = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Permita o uso da câmera no navegador ou digite o código.";
  if (name === "NotFoundError") return "Nenhuma câmera encontrada. Digite o código.";
  return "Não foi possível abrir a câmera. Digite o código.";
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRead: (text: string) => void;
}

const Camera = ({ onRead }: { onRead: (text: string) => void }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let stream: MediaStream | undefined;

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("sem câmera");
        const [media, { default: jsQR }] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then((s) => (stream = s)),
          import("jsqr"),
        ]);
        const video = videoRef.current;
        if (stopped || !video) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = media;
        await video.play();
        if (stopped) return;
        setReady(true);

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        const scan = () => {
          if (stopped || !context) return;
          if (video.videoWidth) {
            const scale = Math.min(1, 640 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            const result = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
            if (result?.data) {
              onReadRef.current(result.data);
              return;
            }
          }
          timer = window.setTimeout(scan, 200);
        };
        scan();
      } catch (e) {
        if (!stopped) setError(cameraError(e));
        stream?.getTracks().forEach((t) => t.stop());
      }
    };
    start();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (error) return <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">{error}</p>;
  return (
    <div className="relative overflow-hidden rounded-lg bg-black">
      <video ref={videoRef} muted playsInline className="aspect-square w-full object-cover" />
      {!ready && <Loader2 className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 animate-spin text-white" />}
    </div>
  );
};

const QrScanner = ({ open, onOpenChange, onRead }: Props) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-sm">
      <DialogHeader>
        <DialogTitle>Ler QR</DialogTitle>
        <DialogDescription>Aponte a câmera para o QR na tela da pessoa.</DialogDescription>
      </DialogHeader>
      {open && <Camera onRead={(text) => { onOpenChange(false); onRead(text); }} />}
    </DialogContent>
  </Dialog>
);

export default QrScanner;
