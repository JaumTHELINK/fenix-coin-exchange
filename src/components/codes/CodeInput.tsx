import { useState } from "react";
import { Loader2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { parseCode, type CodeKind } from "@/lib/codes";
import QrScanner from "./QrScanner";

interface Props {
  kind: CodeKind;
  placeholder: string;
  loading: boolean;
  onCode: (code: string) => void;
}

/** Campo para digitar o código, com leitura do QR pela câmera. */
const CodeInput = ({ kind, placeholder, loading, onCode }: Props) => {
  const { toast } = useToast();
  const [value, setValue] = useState("");
  const [scanning, setScanning] = useState(false);

  const submit = (text: string) => {
    try {
      onCode(parseCode(kind, text));
    } catch (error) {
      toast({ title: "Código inválido", description: (error as Error).message, variant: "destructive" });
    }
  };

  return (
    <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); submit(value); }}>
      <Input
        aria-label={placeholder}
        placeholder={placeholder}
        className="min-w-0 flex-1 basis-48"
        autoComplete="off"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button type="submit" variant="outline" disabled={loading || !value.trim()}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Buscar"}
      </Button>
      <Button type="button" onClick={() => setScanning(true)} disabled={loading}>
        <QrCode className="mr-2 h-4 w-4" /> Ler QR
      </Button>
      <QrScanner open={scanning} onOpenChange={setScanning} onRead={submit} />
    </form>
  );
};

export default CodeInput;
