'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { listarColaboradores } from '@/services/colaboradoresService';
import { Colaborador } from '@/types/colaborador';
import { formatarDataBR } from '@/lib/colaborador';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Navbar } from '@/components/layout/Navbar';
import { Card } from '@/components/ui/Card';
import {
  Users,
  UserCheck,
  UserX,
  UserMinus,
  ArrowRight,
  CalendarClock,
  Gift,
  ShieldAlert,
  Building2,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';

interface AlertaExperiencia {
  colab: Colaborador;
  dataStr: string;
  tipo: string;
  dias: number;
}

type CategoriaAlertaOp = 'ASO' | 'FÉRIAS' | 'NR';

interface AlertaOperacional {
  colab: Colaborador;
  categoria: CategoriaAlertaOp;
  descricao: string;
  dataStr: string;
  dias: number;
}

interface AlertaAniversario {
  colab: Colaborador;
  dia: number;
}

function parseDataLocal(dataStr?: string | null): Date | null {
  if (!dataStr) return null;
  const limpa = dataStr.split('T')[0];
  const partes = limpa.split('-');
  if (partes.length !== 3) return null;
  const ano = Number(partes[0]);
  const mes = Number(partes[1]);
  const dia = Number(partes[2]);
  if (!ano || !mes || !dia) return null;
  return new Date(ano, mes - 1, dia);
}

export default function HomePage() {
  return (
    <ProtectedRoute>
      <HomeConteudo />
    </ProtectedRoute>
  );
}

function HomeConteudo() {
  const {
    user,
    perfil,
    filiaisPermitidas,
    podeVerTodasFiliais,
    temPermissao,
  } = useAuth();
  const podeVerCargos = temPermissao(['admin', 'rh_gestor']);
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [erroCarga, setErroCarga] = useState('');
  const [filtroAlertaOp, setFiltroAlertaOp] = useState<'TODOS' | CategoriaAlertaOp>('TODOS');

  useEffect(() => {
    if (!user || !perfil) return;

    let cancelado = false;

    async function buscarDados() {
      try {
        const dados = await listarColaboradores(false, filiaisPermitidas, podeVerTodasFiliais);
        if (!cancelado) {
          setColaboradores(dados);
        }
      } catch (err) {
        console.error('Erro ao carregar dados do dashboard:', err);
        if (!cancelado) {
          setErroCarga('Não foi possível carregar os dados do painel. Verifique sua conexão ou permissões.');
        }
      } finally {
        if (!cancelado) {
          setCarregandoDados(false);
        }
      }
    }

    buscarDados();

    return () => {
      cancelado = true;
    };
  }, [user, perfil, filiaisPermitidas, podeVerTodasFiliais]);

  const painel = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const limiteExp = new Date(hoje);
    limiteExp.setDate(limiteExp.getDate() + 15);

    const limiteOperacional = new Date(hoje);
    limiteOperacional.setDate(limiteOperacional.getDate() + 30);

    const mesAtual = hoje.getMonth() + 1;
    const nomeMes = hoje.toLocaleString('pt-BR', { month: 'long' });
    const nomeMesFormatado = nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1);

    let ativos = 0;
    let ferias = 0;
    let afastados = 0;
    let inativos = 0;
    const expVencendo: AlertaExperiencia[] = [];
    const alertasOperacionais: AlertaOperacional[] = [];
    const aniversariantes: AlertaAniversario[] = [];
    const efetivoPorFilialMap = new Map<string, number>();
    const motivosMap = new Map<string, number>();

    // Últimos 6 meses para admissões x desligamentos
    const mesesRecentes: { chave: string; rotulo: string; admissoes: number; desligamentos: number }[] = [];
    const mapaMeses = new Map<string, { chave: string; rotulo: string; admissoes: number; desligamentos: number }>();
    for (let i = 5; i >= 0; i--) {
      const ref = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const chave = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
      const rotulo = ref.toLocaleString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');
      const item = { chave, rotulo, admissoes: 0, desligamentos: 0 };
      mesesRecentes.push(item);
      mapaMeses.set(chave, item);
    }

    const calcularDiffDias = (alvo: Date) =>
      Math.round((alvo.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));

    colaboradores.forEach((c) => {
      if (c.status === 'INATIVO') {
        inativos++;
        const motivo = (c.motivo_demissao || 'Não informado').trim().toUpperCase();
        motivosMap.set(motivo, (motivosMap.get(motivo) || 0) + 1);
      } else {
        if (c.status === 'FÉRIAS') ferias++;
        else if (c.status === 'AFASTADO') afastados++;
        else ativos++;

        const filial = c.matriz_filial?.trim() || 'Sem filial';
        efetivoPorFilialMap.set(filial, (efetivoPorFilialMap.get(filial) || 0) + 1);
      }

      // Movimentações dos últimos 6 meses
      if (c.data_admissao) {
        const chaveAdm = c.data_admissao.slice(0, 7);
        const mesAdm = mapaMeses.get(chaveAdm);
        if (mesAdm) mesAdm.admissoes++;
      }
      if (c.data_demissao) {
        const chaveDem = c.data_demissao.slice(0, 7);
        const mesDem = mapaMeses.get(chaveDem);
        if (mesDem) mesDem.desligamentos++;
      }

      if (c.status === 'INATIVO') return;

      if (c.data_nascimento) {
        const partes = c.data_nascimento.split('-');
        if (partes.length === 3) {
          const [, mes, dia] = partes;
          if (parseInt(mes, 10) === mesAtual) {
            aniversariantes.push({ colab: c, dia: parseInt(dia, 10) });
          }
        }
      }

      const verificarExperiencia = (dataStr?: string | null, tipo?: string) => {
        const dataExp = parseDataLocal(dataStr);
        if (!dataExp || !dataStr) return;
        if (dataExp >= hoje && dataExp <= limiteExp) {
          expVencendo.push({
            colab: c,
            dataStr,
            tipo: tipo || '',
            dias: calcularDiffDias(dataExp),
          });
        }
      };

      verificarExperiencia(c.fim_experiencia_1, '1º Período (45d)');
      verificarExperiencia(c.fim_experiencia_2, '2º Período (90d)');

      const verificarOperacional = (
        dataStr: string | null | undefined,
        categoria: CategoriaAlertaOp,
        descricao: string
      ) => {
        const dataAlvo = parseDataLocal(dataStr);
        if (!dataAlvo || !dataStr) return;
        if (dataAlvo <= limiteOperacional) {
          alertasOperacionais.push({
            colab: c,
            categoria,
            descricao,
            dataStr,
            dias: calcularDiffDias(dataAlvo),
          });
        }
      };

      verificarOperacional(c.vencimento_aso, 'ASO', 'Exame Periódico (ASO)');
      verificarOperacional(c.limite_ferias, 'FÉRIAS', 'Limite Período Concessivo');
      (c.nrs || []).forEach((nr) => {
        verificarOperacional(nr.validade, 'NR', nr.nome);
      });
    });

    aniversariantes.sort((a, b) => a.dia - b.dia);
    expVencendo.sort((a, b) => a.dias - b.dias);
    alertasOperacionais.sort((a, b) => a.dias - b.dias);

    const efetivoPorFilial = [...efetivoPorFilialMap.entries()]
      .map(([filial, total]) => ({ filial, total }))
      .sort((a, b) => b.total - a.total);

    const motivosDesligamento = [...motivosMap.entries()]
      .map(([motivo, total]) => ({ motivo, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    const totalAdmissoes6m = mesesRecentes.reduce((acc, m) => acc + m.admissoes, 0);
    const totalDesligamentos6m = mesesRecentes.reduce((acc, m) => acc + m.desligamentos, 0);
    const efetivoAtual = ativos + ferias + afastados;

    return {
      total: colaboradores.length,
      ativos,
      ferias,
      afastados,
      inativos,
      efetivoAtual,
      expVencendo,
      alertasOperacionais,
      aniversariantes,
      nomeMesAtual: nomeMesFormatado,
      efetivoPorFilial,
      mesesRecentes,
      totalAdmissoes6m,
      totalDesligamentos6m,
      motivosDesligamento,
    };
  }, [colaboradores]);

  const alertasOpFiltrados = useMemo(() => {
    if (filtroAlertaOp === 'TODOS') return painel.alertasOperacionais;
    return painel.alertasOperacionais.filter((a) => a.categoria === filtroAlertaOp);
  }, [painel.alertasOperacionais, filtroAlertaOp]);

  if (carregandoDados) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const maxPorFilial = painel.efetivoPorFilial[0]?.total || 1;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Painel Geral</h1>
          <p className="text-sm text-slate-500 mt-1">
            Visão consolidada do efetivo da RS Florestal
          </p>
        </div>

        {erroCarga && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {erroCarga}
          </div>
        )}

        {/* Cards Principais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="flex items-center gap-4 py-5">
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider block">Total Registrado</span>
              <span className="text-2xl font-bold text-slate-900 block mt-0.5">{painel.total}</span>
            </div>
          </Card>

          <Card className="flex items-center gap-4 py-5 border-l-4 border-l-emerald-500">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-emerald-700 uppercase tracking-wider block">Colaboradores Ativos</span>
              <span className="text-2xl font-bold text-slate-900 block mt-0.5">{painel.ativos}</span>
            </div>
          </Card>

          <Card className="flex items-center gap-4 py-5 border-l-4 border-l-blue-500">
            <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <UserMinus className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-blue-700 uppercase tracking-wider block">Férias / Afastados</span>
              <span className="text-2xl font-bold text-slate-900 block mt-0.5">
                {painel.ferias + painel.afastados}
              </span>
              <span className="text-[11px] text-slate-500 block">
                {painel.ferias} férias • {painel.afastados} afast.
              </span>
            </div>
          </Card>

          <Card className="flex items-center gap-4 py-5 border-l-4 border-l-amber-500">
            <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <UserX className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-amber-700 uppercase tracking-wider block">Desligados / Inativos</span>
              <span className="text-2xl font-bold text-slate-900 block mt-0.5">{painel.inativos}</span>
            </div>
          </Card>
        </div>

        {/* Acesso Rápido + Experiência + Aniversariantes */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              Acesso Rápido
            </h2>

            <Link href="/colaboradores" className="group block">
              <Card className="hover:border-emerald-500 hover:shadow-md transition-all flex items-center justify-between py-5">
                <div>
                  <h3 className="font-semibold text-slate-800 group-hover:text-emerald-700 transition-colors">Gerenciar Colaboradores</h3>
                  <p className="text-xs text-slate-500 mt-1">Consultar fichas e exportar excel</p>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
              </Card>
            </Link>

            {podeVerCargos && (
              <Link href="/cargos" className="group block">
                <Card className="hover:border-emerald-500 hover:shadow-md transition-all flex items-center justify-between py-5">
                  <div>
                    <h3 className="font-semibold text-slate-800 group-hover:text-emerald-700 transition-colors">Estrutura de Cargos</h3>
                    <p className="text-xs text-slate-500 mt-1">Tabela salarial e jornadas padrão</p>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
                </Card>
              </Link>
            )}
          </div>

          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="flex flex-col gap-3">
                <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-amber-500" />
                  Vencimento de Experiência
                </h2>
                <Card className="flex-1 p-0 overflow-hidden">
                  <div className="p-4 bg-amber-50/50 border-b border-slate-100">
                    <p className="text-xs text-slate-600 font-medium">Contratos a vencer nos próximos 15 dias</p>
                  </div>
                  <div className="max-h-[280px] overflow-y-auto p-2">
                    {painel.expVencendo.length === 0 ? (
                      <div className="py-6 text-center text-sm text-slate-400">Nenhum contrato a vencer em breve.</div>
                    ) : (
                      <div className="space-y-1">
                        {painel.expVencendo.map((alerta, idx) => (
                          <div key={idx} className="flex items-start justify-between p-3 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-colors">
                            <div>
                              <p className="text-sm font-bold text-slate-800">{alerta.colab.nome}</p>
                              <p className="text-xs text-slate-500">{alerta.colab.funcao || 'Sem função'} • {alerta.tipo}</p>
                            </div>
                            <div className="text-right">
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${alerta.dias <= 3 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                                {alerta.dias === 0 ? 'Hoje!' : `Faltam ${alerta.dias} dias`}
                              </span>
                              <p className="text-[11px] text-slate-400 mt-1 font-mono">{formatarDataBR(alerta.dataStr)}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              </div>

              <div className="flex flex-col gap-3">
                <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                  <Gift className="w-4 h-4 text-emerald-500" />
                  Aniversariantes de {painel.nomeMesAtual || '...'}
                </h2>
                <Card className="flex-1 p-0 overflow-hidden">
                  <div className="max-h-[330px] overflow-y-auto p-2">
                    {painel.aniversariantes.length === 0 ? (
                      <div className="py-8 text-center text-sm text-slate-400">Nenhum aniversariante neste mês.</div>
                    ) : (
                      <div className="space-y-1">
                        {painel.aniversariantes.map((niver, idx) => (
                          <div key={idx} className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-colors">
                            <div className="w-10 h-10 shrink-0 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold shadow-xs">
                              {niver.dia}
                            </div>
                            <div className="truncate">
                              <p className="text-sm font-bold text-slate-800 truncate">{niver.colab.nome}</p>
                              <p className="text-xs text-slate-500 truncate">{niver.colab.matriz_filial || 'RS Florestal'}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </div>

        {/* Alertas Operacionais: ASO, Férias e NRs */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-500" />
              Alertas Operacionais — ASO, Férias & NRs (vencidos ou até 30 dias)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(['TODOS', 'ASO', 'FÉRIAS', 'NR'] as const).map((cat) => {
                const qtd =
                  cat === 'TODOS'
                    ? painel.alertasOperacionais.length
                    : painel.alertasOperacionais.filter((a) => a.categoria === cat).length;
                const ativo = filtroAlertaOp === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFiltroAlertaOp(cat)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      ativo
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat === 'TODOS' ? 'Todos' : cat} ({qtd})
                  </button>
                );
              })}
            </div>
          </div>

          <Card className="p-0 overflow-hidden">
            <div className="max-h-[280px] overflow-y-auto divide-y divide-slate-100">
              {alertasOpFiltrados.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  Nenhum vencimento de ASO, Férias ou NR registrado para os próximos 30 dias.
                </div>
              ) : (
                alertasOpFiltrados.map((alerta, idx) => (
                  <div
                    key={`${alerta.colab.id}-${alerta.categoria}-${alerta.descricao}-${idx}`}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                            alerta.categoria === 'ASO'
                              ? 'bg-purple-100 text-purple-700'
                              : alerta.categoria === 'FÉRIAS'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-teal-100 text-teal-800'
                          }`}
                        >
                          {alerta.categoria}
                        </span>
                        <p className="text-sm font-bold text-slate-800 truncate">{alerta.colab.nome}</p>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {alerta.descricao} • {alerta.colab.matriz_filial || 'RS Florestal'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          alerta.dias < 0
                            ? 'bg-red-100 text-red-700'
                            : alerta.dias <= 7
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {alerta.dias < 0
                          ? `Vencido há ${Math.abs(alerta.dias)}d`
                          : alerta.dias === 0
                            ? 'Vence hoje!'
                            : `Faltam ${alerta.dias}d`}
                      </span>
                      <p className="text-[11px] text-slate-400 mt-1 font-mono">
                        {formatarDataBR(alerta.dataStr)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Indicadores Gerenciais */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" />
              Efetivo Ativo por Unidade / Filial ({painel.efetivoAtual})
            </h2>
            <Card className="space-y-3">
              {painel.efetivoPorFilial.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">Sem dados de unidades.</p>
              ) : (
                painel.efetivoPorFilial.map((item) => {
                  const pct = painel.efetivoAtual > 0 ? Math.round((item.total / painel.efetivoAtual) * 100) : 0;
                  const largura = Math.max(4, Math.round((item.total / maxPorFilial) * 100));
                  return (
                    <div key={item.filial} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 truncate pr-2">{item.filial}</span>
                        <span className="font-semibold text-slate-900 shrink-0">
                          {item.total} <span className="text-slate-400 font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${largura}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </Card>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              Movimentações (Últimos 6 Meses) & Desligamentos
            </h2>
            <Card className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                  <span className="text-[11px] font-semibold text-emerald-700 uppercase block">Admissões (6m)</span>
                  <span className="text-xl font-bold text-emerald-900">{painel.totalAdmissoes6m}</span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
                  <span className="text-[11px] font-semibold text-amber-700 uppercase block">Desligamentos (6m)</span>
                  <span className="text-xl font-bold text-amber-900">{painel.totalDesligamentos6m}</span>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-2 text-center">
                {painel.mesesRecentes.map((m) => (
                  <div key={m.chave} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-semibold uppercase text-slate-500 block">
                      {m.rotulo}
                    </span>
                    <div className="mt-1 space-y-0.5 text-xs font-bold">
                      <div className="text-emerald-700">+{m.admissoes}</div>
                      <div className="text-amber-700">-{m.desligamentos}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Principais Motivos de Desligamento
                </h3>
                {painel.motivosDesligamento.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum desligamento registrado.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {painel.motivosDesligamento.map((m) => (
                      <li key={m.motivo} className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 truncate pr-2">{m.motivo}</span>
                        <span className="font-semibold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-full">
                          {m.total}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
