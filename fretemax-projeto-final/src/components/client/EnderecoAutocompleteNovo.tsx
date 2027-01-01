// =========================================================
// Campo de endereço com o Places (New) (caminho atual; só com VITE_MAPS_NOVO=true).
// Mesma interface do campo legado do /cliente: entrega ao formulário o lugar no formato
// antigo (lugarParaFormatoAntigo), então rua, número, bairro, cidade, UF, CEP e
// coordenadas são lidos pelo mesmo código de sempre.
// =========================================================
import { useEffect, useRef, useState } from 'react';
import {
  CAMPOS_DO_LUGAR, ESPERA_BUSCA_MS, deveBuscar, lugarParaFormatoAntigo, pedidoDeSugestoes,
  type LugarNoFormatoAntigo,
} from '../../lib/mapsNavegador';

type Sugestao = { texto: string; previsao: { toPlace: () => { fetchFields: (o: unknown) => Promise<unknown> } & Record<string, unknown> } };

type Props = {
  mapsReady: boolean;
  value: string;
  placeholder?: string;
  className?: string;
  onPlaceSelected: (lugar: LugarNoFormatoAntigo) => void;
  onChangeText: (texto: string) => void;
  onBlur?: () => void;
};

type BibliotecaPlaces = {
  AutocompleteSuggestion: { fetchAutocompleteSuggestions: (p: unknown) => Promise<{ suggestions?: { placePrediction?: { text?: { toString: () => string }; toPlace: Sugestao['previsao']['toPlace'] } }[] }> };
  AutocompleteSessionToken: new () => unknown;
};

async function bibliotecaPlaces(): Promise<BibliotecaPlaces | null> {
  const maps = (window as unknown as { google?: { maps?: { importLibrary?: (n: string) => Promise<unknown> } } }).google?.maps;
  if (!maps?.importLibrary) return null;
  return (await maps.importLibrary('places')) as BibliotecaPlaces;
}

export default function EnderecoAutocompleteNovo({ mapsReady, value, placeholder, className, onPlaceSelected, onChangeText, onBlur }: Props) {
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [aberto, setAberto] = useState(false);
  const token = useRef<unknown>(null);
  const escolhendo = useRef(false);
  const ultimaBusca = useRef(0);

  useEffect(() => {
    if (!mapsReady || !aberto || !deveBuscar(value)) { setSugestoes([]); return; }
    const esta = ++ultimaBusca.current;
    const espera = setTimeout(async () => {
      try {
        const lib = await bibliotecaPlaces();
        if (!lib) return;
        if (!token.current) token.current = new lib.AutocompleteSessionToken();
        const r = await lib.AutocompleteSuggestion.fetchAutocompleteSuggestions(pedidoDeSugestoes(value, token.current));
        if (esta !== ultimaBusca.current) return; // resposta de uma digitação antiga
        setSugestoes((r.suggestions ?? [])
          .filter((s) => s.placePrediction)
          .map((s) => ({ texto: String(s.placePrediction!.text?.toString() ?? ''), previsao: s.placePrediction! })));
      } catch (e) {
        console.error('[Endereço] Falha nas sugestões do Places (New):', e);
        setSugestoes([]);
      }
    }, ESPERA_BUSCA_MS);
    return () => clearTimeout(espera);
  }, [mapsReady, value, aberto]);

  const escolher = async (s: Sugestao) => {
    escolhendo.current = true;
    setAberto(false);
    setSugestoes([]);
    try {
      const lugar = s.previsao.toPlace();
      await lugar.fetchFields({ fields: [...CAMPOS_DO_LUGAR] });
      token.current = null; // a sessão de busca termina na escolha
      const antigo = lugarParaFormatoAntigo(lugar as never);
      if (antigo) onPlaceSelected(antigo);
      else onChangeText(s.texto);
    } catch (e) {
      console.error('[Endereço] Falha ao ler o lugar escolhido:', e);
      onChangeText(s.texto);
    } finally {
      escolhendo.current = false;
    }
  };

  return (
    <div className="relative">
      <input
        type="text"
        className={className}
        placeholder={placeholder}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-expanded={aberto && sugestoes.length > 0}
        aria-autocomplete="list"
        onChange={(e) => { setAberto(true); onChangeText(e.target.value); }}
        onFocus={() => setAberto(true)}
        onBlur={() => {
          // Espera o clique na sugestão antes de cair na geocodificação do texto.
          setTimeout(() => { if (!escolhendo.current) { setAberto(false); onBlur?.(); } }, 150);
        }}
      />
      {aberto && sugestoes.length > 0 && (
        <ul role="listbox" className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg">
          {sugestoes.map((s, i) => (
            <li key={`${i}-${s.texto}`} role="option" aria-selected={false}>
              <button
                type="button"
                className="block w-full px-4 py-3 text-left text-sm hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => escolher(s)}
              >
                {s.texto}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
