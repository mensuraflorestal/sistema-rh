'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { listarColaboradores, salvarColaborador } from '@/services/colaboradoresService';
import { Colaborador } from '@/types/colaborador';
import { normalizarCpf, normalizarStatus } from '@/lib/colaborador';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Navbar } from '@/components/layout/Navbar';
import { FiltrosColaboradores } from '@/components/colaboradores/FiltrosColaboradores';
import {
  TabelaColaboradores,
  type CampoOrdenacao,
  type DirecaoOrdenacao,
} from '@/components/colaboradores/TabelaColaboradores';
import { Button } from '@/components/ui/Button';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { ModalColaborador } from '@/components/colaboradores/ModalColaborador';
import { FormColaboradorModal } from '@/components/colaboradores/FormColaboradorModal';
import { exportarColaboradoresXLSX } from '@/services/excelService';
import { obterFinanceiroEmLote } from '@/services/financeiroService';
import { ModalStatusRapido } from '@/components/colaboradores/ModalStatusRapido';
import { useAuth } from '@/contexts/AuthContext';

const ITENS_POR_PAGINA = 15;

export default function ColaboradoresPage() {
  return (
    <ProtectedRoute>
      <ColaboradoresConteudo />
    </ProtectedRoute>
  );
}

function ColaboradoresConteudo() {
  const {
    user,
    perfil,
    temPermissao,
    podeVerTodasFiliais,
    filiaisPermitidas
  } = useAuth();
  const podeEditar = temPermissao(['admin', 'rh_gestor']);

  const [todos, setTodos] = useState<Colaborador[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('TODOS');
  const [filtroFilial, setFiltroFilial] = useState('TODOS');
  const [filtroGrupo, setFiltroGrupo] = useState('TODOS');
  const [filtroEquipe, setFiltroEquipe] = useState('TODOS');
  const [filtroFuncao, setFiltroFuncao] = useState('TODOS');
  const [colunaOrdenada, setColunaOrdenada] = useState<CampoOrdenacao | null>(null);
  const [direcaoOrdenacao, setDirecaoOrdenacao] = useState<DirecaoOrdenacao>('asc');
  const [pagina, setPagina] = useState(1);
  const [formAberto, setFormAberto] = useState(false);
  const [colaboradorEditando, setColaboradorEditando] = useState<Colaborador | null>(null);
  const [sincronizando, setSincronizando] = useState(false);
  const [ultimaSinc, setUltimaSinc] = useState<string>('');
  const [erroCarga, setErroCarga] = useState('');

  const [colaboradorSelecionado, setColaboradorSelecionado] = useState<Colaborador | null>(null);
  const [colabMudarStatus, setColabMudarStatus] = useState<Colaborador | null>(null);

  const sincronizarDados = useCallback(async (forcarRemoto = false, mostrarLoading = false) => {
    if (mostrarLoading) setSincronizando(true);
    try {
      const dados = await listarColaboradores(forcarRemoto, filiaisPermitidas, podeVerTodasFiliais);
      setTodos(dados);
      setErroCarga('');
      const agora = new Date();
      setUltimaSinc(agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      console.error('Erro ao sincronizar colaboradores:', err);
      setErroCarga('Não foi possível carregar os colaboradores. Verifique sua conexão ou permissões e tente sincronizar novamente.');
    } finally {
      if (mostrarLoading) setSincronizando(false);
      setCarregando(false);
    }
  }, [filiaisPermitidas, podeVerTodasFiliais]);

  useEffect(() => {
    if (!user || !perfil) return;

    let cancelado = false;

    async function carregarInicial() {
      try {
        const dados = await listarColaboradores(false, filiaisPermitidas, podeVerTodasFiliais);
        if (!cancelado) {
          setTodos(dados);
          setErroCarga('');
          const agora = new Date();
          setUltimaSinc(agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        }
      } catch (err) {
        console.error('Erro ao sincronizar colaboradores:', err);
        if (!cancelado) {
          setErroCarga('Não foi possível carregar os colaboradores. Verifique sua conexão ou permissões e tente sincronizar novamente.');
        }
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    carregarInicial();

    return () => {
      cancelado = true;
    };
  }, [user, perfil, filiaisPermitidas, podeVerTodasFiliais]);

  useEffect(() => {
    const INTERVALO_MS = 60 * 60 * 1000;
    const intervalo = setInterval(() => {
      if (document.visibilityState === 'visible' && user && perfil) {
        sincronizarDados(true, false);
      }
    }, INTERVALO_MS);

    return () => clearInterval(intervalo);
  }, [user, perfil, sincronizarDados]);

  async function lidarComSalvar(dados: Colaborador) {
    const salvo = await salvarColaborador(dados, {
      filiaisPermitidas,
      podeVerTodas: podeVerTodasFiliais,
      podeVerFinanceiro: podeEditar,
    });

    setTodos((atuais) => {
      const idx = atuais.findIndex((c) => String(c.id) === String(salvo.id));
      if (idx >= 0) {
        const copia = [...atuais];
        copia[idx] = salvo;
        return copia;
      }
      return [salvo, ...atuais];
    });

    if (colaboradorSelecionado && String(colaboradorSelecionado.id) === String(salvo.id)) {
      setColaboradorSelecionado(salvo);
    }

    setFormAberto(false);
    setColaboradorEditando(null);
  }

  const colaboradoresNoEscopo = useMemo(() => {
    if (podeVerTodasFiliais) return todos;
    return todos.filter(
      (c) => Boolean(c.matriz_filial && filiaisPermitidas.includes(c.matriz_filial))
    );
  }, [todos, podeVerTodasFiliais, filiaisPermitidas]);

  const opcoesFiliais = useMemo(
    () =>
      [...new Set(colaboradoresNoEscopo.map((c) => c.matriz_filial?.trim()).filter(Boolean) as string[])]
        .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [colaboradoresNoEscopo]
  );

  const opcoesGrupos = useMemo(
    () =>
      [...new Set(colaboradoresNoEscopo.map((c) => c.grupo?.trim()).filter(Boolean) as string[])]
        .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [colaboradoresNoEscopo]
  );

  const opcoesEquipes = useMemo(
    () =>
      [...new Set(colaboradoresNoEscopo.map((c) => c.equipe?.trim()).filter(Boolean) as string[])]
        .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [colaboradoresNoEscopo]
  );

  const opcoesFuncoes = useMemo(
    () =>
      [...new Set(colaboradoresNoEscopo.map((c) => c.funcao?.trim()).filter(Boolean) as string[])]
        .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [colaboradoresNoEscopo]
  );

  const filtrados = useMemo(() => {
    const termo = busca.toLowerCase().trim();
    const termoDigitos = normalizarCpf(termo);

    return colaboradoresNoEscopo.filter((c) => {
      const matchStatus =
        filtroStatus === 'TODOS' || normalizarStatus(c.status) === filtroStatus;
      const matchFilial =
        filtroFilial === 'TODOS' || c.matriz_filial?.trim() === filtroFilial;
      const matchGrupo =
        filtroGrupo === 'TODOS' || c.grupo?.trim() === filtroGrupo;
      const matchEquipe =
        filtroEquipe === 'TODOS' || c.equipe?.trim() === filtroEquipe;
      const matchFuncao =
        filtroFuncao === 'TODOS' || c.funcao?.trim() === filtroFuncao;
      const matchBusca =
        !termo ||
        c.nome.toLowerCase().includes(termo) ||
        c.cpf?.includes(termo) ||
        (termoDigitos.length > 0 && normalizarCpf(c.cpf).includes(termoDigitos)) ||
        c.registro?.toLowerCase().includes(termo);

      return (
        matchStatus &&
        matchFilial &&
        matchGrupo &&
        matchEquipe &&
        matchFuncao &&
        matchBusca
      );
    });
  }, [
    colaboradoresNoEscopo,
    busca,
    filtroStatus,
    filtroFilial,
    filtroGrupo,
    filtroEquipe,
    filtroFuncao,
  ]);

  function limparFiltros() {
    setBusca('');
    setFiltroStatus('TODOS');
    setFiltroFilial('TODOS');
    setFiltroGrupo('TODOS');
    setFiltroEquipe('TODOS');
    setFiltroFuncao('TODOS');
    setPagina(1);
  }

  function alternarOrdenacao(campo: CampoOrdenacao) {
    setPagina(1);
    if (colunaOrdenada === campo) {
      if (direcaoOrdenacao === 'asc') {
        setDirecaoOrdenacao('desc');
      } else {
        setColunaOrdenada(null);
        setDirecaoOrdenacao('asc');
      }
    } else {
      setColunaOrdenada(campo);
      setDirecaoOrdenacao('asc');
    }
  }

  const ordenados = useMemo(() => {
    if (!colunaOrdenada) return filtrados;

    return [...filtrados].sort((a, b) => {
      let valorA: string | number = '';
      let valorB: string | number = '';

      if (colunaOrdenada === 'registro') {
        const numA = Number(a.registro);
        const numB = Number(b.registro);
        if (!isNaN(numA) && !isNaN(numB) && a.registro && b.registro) {
          return direcaoOrdenacao === 'asc' ? numA - numB : numB - numA;
        }
        valorA = a.registro || '';
        valorB = b.registro || '';
      } else if (colunaOrdenada === 'nome') {
        valorA = a.nome || '';
        valorB = b.nome || '';
      } else if (colunaOrdenada === 'funcao') {
        valorA = a.funcao || '';
        valorB = b.funcao || '';
      } else if (colunaOrdenada === 'matriz_filial') {
        valorA = a.matriz_filial || '';
        valorB = b.matriz_filial || '';
      } else if (colunaOrdenada === 'status') {
        valorA = a.status || '';
        valorB = b.status || '';
      }

      const comparacao = String(valorA).localeCompare(String(valorB), 'pt-BR', {
        sensitivity: 'base',
        numeric: true,
      });

      return direcaoOrdenacao === 'asc' ? comparacao : -comparacao;
    });
  }, [filtrados, colunaOrdenada, direcaoOrdenacao]);

  async function lidarComExportacao() {
    try {
      // Salário e dados bancários só entram para admin/rh_gestor
      const financeiro = podeEditar
        ? await obterFinanceiroEmLote(ordenados.map((c) => c.id))
        : null;
      await exportarColaboradoresXLSX(ordenados, 'relatorio_rs_florestal', financeiro);
    } catch (err) {
      console.error('Erro ao exportar colaboradores:', err);
      setErroCarga('Não foi possível gerar a planilha. Verifique sua conexão ou permissões e tente novamente.');
    }
  }

  async function lidarComAlteracaoStatus(dadosAtualizados: Partial<Colaborador>) {
    if (!colabMudarStatus) return;

    const atualizado = await salvarColaborador(
      {
        id: colabMudarStatus.id,
        ...dadosAtualizados,
      },
      { filiaisPermitidas, podeVerTodas: podeVerTodasFiliais, podeVerFinanceiro: podeEditar }
    );

    setTodos((atuais) =>
      atuais.map((c) => (String(c.id) === String(atualizado.id) ? atualizado : c))
    );

    if (colaboradorSelecionado && String(colaboradorSelecionado.id) === String(atualizado.id)) {
      setColaboradorSelecionado(atualizado);
    }

    setColabMudarStatus(null);
  }

  const totalPaginas = Math.ceil(ordenados.length / ITENS_POR_PAGINA);
  const itensExibidos = useMemo(() => {
    const inicio = (pagina - 1) * ITENS_POR_PAGINA;
    return ordenados.slice(inicio, inicio + ITENS_POR_PAGINA);
  }, [ordenados, pagina]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Colaboradores</h1>
            <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
              <span>{filtrados.length} registros</span>
              <span>•</span>
              <span>Atualizado às {ultimaSinc || '--:--'}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variante="secondary"
              onClick={() => sincronizarDados(true, true)}
              disabled={sincronizando}
              className="gap-2 text-xs h-9 border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Atualizar dados agora"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${sincronizando ? 'animate-spin text-emerald-600' : ''}`} />
              <span>{sincronizando ? 'Atualizando...' : 'Sincronizar'}</span>
            </Button>

            {podeEditar && (
              <Button onClick={() => setFormAberto(true)} className="cursor-pointer">
                Novo Colaborador
              </Button>
            )}
          </div>
        </div>

        {erroCarga && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {erroCarga}
          </div>
        )}

        <FiltrosColaboradores
          busca={busca}
          onBuscaChange={(v) => {
            setBusca(v);
            setPagina(1);
          }}
          status={filtroStatus}
          onStatusChange={(v) => {
            setFiltroStatus(v);
            setPagina(1);
          }}
          filial={filtroFilial}
          onFilialChange={(v) => {
            setFiltroFilial(v);
            setPagina(1);
          }}
          opcoesFiliais={opcoesFiliais}
          grupo={filtroGrupo}
          onGrupoChange={(v) => {
            setFiltroGrupo(v);
            setPagina(1);
          }}
          opcoesGrupos={opcoesGrupos}
          equipe={filtroEquipe}
          onEquipeChange={(v) => {
            setFiltroEquipe(v);
            setPagina(1);
          }}
          opcoesEquipes={opcoesEquipes}
          funcao={filtroFuncao}
          onFuncaoChange={(v) => {
            setFiltroFuncao(v);
            setPagina(1);
          }}
          opcoesFuncoes={opcoesFuncoes}
          aoLimparFiltros={limparFiltros}
          totalFiltrados={filtrados.length}
          aoExportarExcel={lidarComExportacao}
        />

        {carregando ? (
          <div className="py-20 flex justify-center">
            <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            <TabelaColaboradores
              colaboradores={itensExibidos}
              aoSelecionar={(colab) => setColaboradorSelecionado(colab)}
              colunaOrdenada={colunaOrdenada}
              direcao={direcaoOrdenacao}
              aoAlternarOrdenacao={alternarOrdenacao}
            />

            {totalPaginas > 1 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-sm text-slate-500">
                  Página {pagina} de {totalPaginas}
                </span>
                <div className="flex gap-2">
                  <Button
                    variante="secondary"
                    disabled={pagina === 1}
                    onClick={() => setPagina((p) => p - 1)}
                    className="h-9 px-3 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button
                    variante="secondary"
                    disabled={pagina === totalPaginas}
                    onClick={() => setPagina((p) => p + 1)}
                    className="h-9 px-3 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <ModalColaborador
        colaborador={colaboradorSelecionado}
        aoFechar={() => setColaboradorSelecionado(null)}
        aoEditar={(colab) => {
          setColaboradorEditando(colab);
          setFormAberto(true);
        }}
        aoMudarStatus={(colab) => setColabMudarStatus(colab)}
      />

      <FormColaboradorModal
        aberto={formAberto}
        colaboradorParaEditar={colaboradorEditando}
        aoFechar={() => {
          setFormAberto(false);
          setColaboradorEditando(null);
        }}
        aoSalvar={lidarComSalvar}
      />

      <ModalStatusRapido
        aberto={Boolean(colabMudarStatus)}
        colaborador={colabMudarStatus}
        aoFechar={() => setColabMudarStatus(null)}
        aoConfirmar={lidarComAlteracaoStatus}
      />
    </div>
  );
}