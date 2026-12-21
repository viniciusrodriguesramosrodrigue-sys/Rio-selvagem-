import { RotateCw } from 'lucide-react';

export function RotatePrompt() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#14221a] px-8 text-center text-[#f3ebdc]">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-xl border border-[#cfa052]/50 bg-[#2c1f14] text-[#d8ad62]">
        <RotateCw className="h-8 w-8" />
      </div>
      <h2 className="font-display text-2xl font-bold tracking-tight text-[#f5ecd9]">
        Gire o celular na horizontal
      </h2>
      <p className="mt-2 max-w-xs text-sm text-[#c7beab]">
        Rio Selvagem foi feito para jogar com o aparelho deitado, aproveitando toda a tela do rio e os controles nos polegares.
      </p>
    </div>
  );
}
