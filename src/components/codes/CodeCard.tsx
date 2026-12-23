import { QRCodeSVG } from "qrcode.react";
import { formatCode, qrPayload, type CodeKind } from "@/lib/codes";

/** QR em fundo branco com margem, para ser lido também na tela escura do celular. */
const CodeCard = ({ kind, code }: { kind: CodeKind; code: string }) => (
  <div className="flex flex-col items-center gap-3">
    <div className="rounded-xl bg-white p-4 shadow-card">
      <QRCodeSVG value={qrPayload(kind, code)} size={192} level="M" title={`QR do código ${formatCode(code)}`} />
    </div>
    <p className="font-mono text-2xl font-bold tracking-widest text-foreground">{formatCode(code)}</p>
  </div>
);

export default CodeCard;
