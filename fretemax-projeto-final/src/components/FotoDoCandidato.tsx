// =========================================================
// NOME DO ARQUIVO: src/components/FotoDoCandidato.tsx
// UX-4c: foto de perfil de quem se candidatou, no cartão do candidato da
// empresa. O servidor (lerFotoPerfil) só entrega a foto a membro ativo da
// empresa da vaga; sem foto, sem serviço ou com erro, mostra as iniciais.
// =========================================================

import { useEffect, useState } from 'react';

import { useServicosPrivacidade } from '../context/privacidadeContexto';
import { iniciais } from '../lib/perfilPessoal';

export default function FotoDoCandidato({ uid, vagaId, nome }: { uid: string; vagaId: string; nome: string | null }) {
  const { lerFoto } = useServicosPrivacidade();
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!lerFoto) return undefined;
    let ativo = true;
    lerFoto({ uid, vagaId }).then(f => { if (ativo) setDataUrl(f ? f.dataUrl : null); }, () => undefined);
    return () => { ativo = false; };
  }, [lerFoto, uid, vagaId]);

  if (dataUrl) return <img src={dataUrl} alt={`Foto de ${nome || 'quem se candidatou'}`} className="h-12 w-12 shrink-0 rounded-full object-cover" />;
  return (
    <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-marinho text-sm font-black text-white">
      {iniciais(nome)}
    </span>
  );
}
