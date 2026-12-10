import { Search, FileSpreadsheet, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { STATUS_COLABORADOR } from '@/lib/colaborador';

interface FiltrosProps {
  busca: string;
  onBuscaChange: (v: string) => void;
  status: string;
  onStatusChange: (v: string) => void;
  filial: string;
  onFilialChange: (v: string) => void;
  opcoesFiliais: string[];
  grupo: string;
  onGrupoChange: (v: string) => void;
  opcoesGrupos: string[];
  equipe: string;
  onEquipeChange: (v: string) => void;
  opcoesEquipes: string[];
  funcao: string;
  onFuncaoChange: (v: string) => void;
  opcoesFuncoes: string[];
  aoLimparFiltros: () => void;
  aoExportarExcel: () => void;
  totalFiltrados: number;
}

const classeSelect =
  'h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer max-w-full';

export function FiltrosColaboradores({
  busca,
  onBuscaChange,
  status,
  onStatusChange,
  filial,
  onFilialChange,
  opcoesFiliais,
  grupo,
  onGrupoChange,
  opcoesGrupos,
  equipe,
  onEquipeChange,
  opcoesEquipes,
  funcao,
  onFuncaoChange,
  opcoesFuncoes,
  aoLimparFiltros,
  aoExportarExcel,
  totalFiltrados,
}: FiltrosProps) {
  const temFiltrosAtivos =
    Boolean(busca.trim()) ||
    status !== 'TODOS' ||
    filial !== 'TODOS' ||
    grupo !== 'TODOS' ||
    equipe !== 'TODOS' ||
    funcao !== 'TODOS';

  return (
    <div className="space-y-3">
      {/* Linha principal: Pesquisa + Status + Exportação */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={busca}
            onChange={(e) => onBuscaChange(e.target.value)}
            placeholder="Pesquisar por nome, CPF ou registro..."
            className="w-full h-10 pl-9 pr-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <select
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
            aria-label="Filtrar por situação"
            className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="TODOS">Todos os Estados</option>
            {STATUS_COLABORADOR.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variante="secondary"
            onClick={aoExportarExcel}
            disabled={totalFiltrados === 0}
            className="h-10 px-3.5 text-emerald-800 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-2 text-sm font-medium cursor-pointer"
            title="Exportar registros filtrados para Excel"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Exportar ({totalFiltrados})</span>
          </Button>
        </div>
      </div>

      {/* Linha secundária: Filtros Operacionais */}
      <div className="flex flex-wrap items-center gap-2">
        {opcoesFiliais.length > 1 && (
          <select
            value={filial}
            onChange={(e) => onFilialChange(e.target.value)}
            aria-label="Filtrar por unidade ou filial"
            className={classeSelect}
          >
            <option value="TODOS">Todas as Filiais</option>
            {opcoesFiliais.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        )}

        {opcoesGrupos.length > 0 && (
          <select
            value={grupo}
            onChange={(e) => onGrupoChange(e.target.value)}
            aria-label="Filtrar por grupo operacional"
            className={classeSelect}
          >
            <option value="TODOS">Todos os Grupos</option>
            {opcoesGrupos.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        )}

        {opcoesEquipes.length > 0 && (
          <select
            value={equipe}
            onChange={(e) => onEquipeChange(e.target.value)}
            aria-label="Filtrar por equipe"
            className={classeSelect}
          >
            <option value="TODOS">Todas as Equipes</option>
            {opcoesEquipes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        )}

        {opcoesFuncoes.length > 0 && (
          <select
            value={funcao}
            onChange={(e) => onFuncaoChange(e.target.value)}
            aria-label="Filtrar por função"
            className={classeSelect}
          >
            <option value="TODOS">Todas as Funções</option>
            {opcoesFuncoes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        )}

        {temFiltrosAtivos && (
          <button
            type="button"
            onClick={aoLimparFiltros}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Limpar filtros
          </button>
        )}
      </div>
    </div>
  );
}
