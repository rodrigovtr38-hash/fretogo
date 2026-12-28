// =========================================================
// NOME DO ARQUIVO: src/hooks/useAgenda.ts
// CONT-3: contratos confirmados da pessoa (as duas modalidades), para o feed
// avisar quando uma vaga choca com a agenda. Falhar a leitura nunca quebra
// o feed: sem agenda não há aviso, e o servidor confere de novo na candidatura.
// =========================================================

import { useEffect, useState } from 'react';

import { useServicosContratos } from '../context/contratosContexto';
import { agendaDosContratos, type ContratoNaAgenda } from '../lib/agenda';

export function useAgendaConfirmada(recarregar: unknown = null): ContratoNaAgenda[] {
  const servicos = useServicosContratos();
  const [ativos, setAtivos] = useState<ContratoNaAgenda[]>([]);
  useEffect(() => {
    let vivo = true;
    servicos.listarMeusContratos()
      .then(itens => { if (vivo) setAtivos(agendaDosContratos(itens)); })
      .catch(() => { if (vivo) setAtivos([]); });
    return () => { vivo = false; };
  }, [servicos, recarregar]);
  return ativos;
}
