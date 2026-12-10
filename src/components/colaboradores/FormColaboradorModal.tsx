'use client';

import { useState, useEffect } from 'react';
import { Colaborador } from '@/types/colaborador';
import { Cargo } from '@/types/cargo';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
  X,
  Briefcase,
  User,
  FileText,
  MapPin,
  CreditCard,
  ShieldCheck,
  Search,
  CalendarClock,
  Plus,
  Trash2,
} from 'lucide-react';
import { listarCargos } from '@/services/cargosService';
import {
  STATUS_COLABORADOR,
  calcularDatasExperiencia,
  cpfValido,
  formatarCep,
  formatarCpf,
  formatarPis,
  formatarTelefone,
  normalizarPossuiDeficiencia,
  normalizarStatus,
} from '@/lib/colaborador';
import { buscarEnderecoPorCep } from '@/services/cepService';
import { ErroCadastroColaborador } from '@/services/colaboradoresService';
import { obterParametros, Parametros } from '@/services/parametrosService';
import { obterFinanceiro, separarFinanceiro } from '@/services/financeiroService';
import { useAuth } from '@/contexts/AuthContext';

const classeSelect =
  'h-10 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed';

interface FormProps {
  aberto: boolean;
  colaboradorParaEditar?: Colaborador | null;
  aoFechar: () => void;
  aoSalvar: (dados: Colaborador) => void | Promise<void>;
}

type AbaForm = 'contrato' | 'pessoal' | 'documentos' | 'endereco' | 'banco' | 'saude_epis';

export function FormColaboradorModal({
  aberto,
  colaboradorParaEditar,
  aoFechar,
  aoSalvar,
}: FormProps) {
  if (!aberto) return null;

  return (
    <FormColaboradorConteudo
      key={colaboradorParaEditar ? String(colaboradorParaEditar.id) : 'novo'}
      colaboradorParaEditar={colaboradorParaEditar}
      aoFechar={aoFechar}
      aoSalvar={aoSalvar}
    />
  );
}

function FormColaboradorConteudo({
  colaboradorParaEditar,
  aoFechar,
  aoSalvar,
}: Omit<FormProps, 'aberto'>) {
  const { temPermissao, temAcessoFilial, podeVerTodasFiliais, filiaisPermitidas } = useAuth();
  const podeVerSalario = temPermissao(['admin', 'rh_gestor']);
  const podeEditar = temPermissao(['admin', 'rh_gestor']);

  const [salvando, setSalvando] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<AbaForm>('contrato');
  const [form, setForm] = useState<Partial<Colaborador>>(() => {
    if (colaboradorParaEditar) {
      return {
        ...colaboradorParaEditar,
        status: normalizarStatus(colaboradorParaEditar.status),
        cpf: formatarCpf(colaboradorParaEditar.cpf),
        pis: colaboradorParaEditar.pis ? formatarPis(colaboradorParaEditar.pis) : '',
        cep: colaboradorParaEditar.cep ? formatarCep(colaboradorParaEditar.cep) : '',
        celular: colaboradorParaEditar.celular ? formatarTelefone(colaboradorParaEditar.celular) : '',
        telefone: colaboradorParaEditar.telefone ? formatarTelefone(colaboradorParaEditar.telefone) : '',
        possui_deficiencia: normalizarPossuiDeficiencia(colaboradorParaEditar.possui_deficiencia),
      };
    }
    const hojeIso = new Date().toISOString().split('T')[0];
    const expInicial = calcularDatasExperiencia(hojeIso);
    return {
      nome: '',
      cpf: '',
      status: 'ATIVO',
      possui_deficiencia: false,
      matriz_filial:
        !podeVerTodasFiliais && filiaisPermitidas.length === 1 ? filiaisPermitidas[0] : '',
      data_admissao: hojeIso,
      fim_experiencia_1: expInicial?.fim1 || '',
      fim_experiencia_2: expInicial?.fim2 || '',
    };
  });
  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [erro, setErro] = useState('');
  const [erroFinanceiro, setErroFinanceiro] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState('');
  const [novaNrNome, setNovaNrNome] = useState('');
  const [novaNrValidade, setNovaNrValidade] = useState('');
  const [parametros, setParametros] = useState<Parametros>({ filiais: [], grupos: [], equipas: [] });

  useEffect(() => {
    let cancelado = false;

    if (colaboradorParaEditar && podeVerSalario) {
      obterFinanceiro(String(colaboradorParaEditar.id))
        .then((fin) => {
          // O que já foi digitado no formulário tem prioridade sobre o carregado
          if (!cancelado) setForm((prev) => ({ ...fin, ...prev }));
        })
        .catch((err) => {
          console.error('Erro ao carregar dados financeiros:', err);
          if (!cancelado) {
            setErroFinanceiro(true);
            setErro('Não foi possível carregar salário e dados bancários. Os campos financeiros não serão alterados ao salvar.');
          }
        });
    }

    listarCargos()
      .then((lista) => {
        if (cancelado) return;
        setCargos(lista);
        if (!colaboradorParaEditar?.funcao || colaboradorParaEditar.cargo_id) return;
        const correspondente = lista.find(
          (c) => c.nome.trim().toLowerCase() === colaboradorParaEditar.funcao?.trim().toLowerCase()
        );
        if (!correspondente) return;
        setForm((prev) =>
          prev.cargo_id ? prev : { ...prev, cargo_id: String(correspondente.id) }
        );
      })
      .catch((err) => {
        console.error('Erro ao carregar cargos:', err);
      });

    obterParametros().then((dados) => {
      if (!cancelado) setParametros(dados);
    }).catch(console.error);

    return () => {
      cancelado = true;
    };
  }, [colaboradorParaEditar, podeVerSalario]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!podeEditar) return;
    setErro('');

    if (!form.nome?.trim()) {
      setErro('Informe o nome completo.');
      setAbaAtiva('contrato');
      return;
    }
    if (!cpfValido(form.cpf)) {
      setErro('Informe um CPF com 11 dígitos.');
      setAbaAtiva('contrato');
      return;
    }
    if (!form.matriz_filial?.trim()) {
      setErro('Selecione a Unidade / Filial do colaborador.');
      setAbaAtiva('contrato');
      return;
    }

    setSalvando(true);
    try {
      const baseDados = erroFinanceiro ? separarFinanceiro(form).publico : form;
      await aoSalvar({
        ...(baseDados as Colaborador),
        nome: form.nome.trim(),
        cpf: formatarCpf(form.cpf),
        matriz_filial: form.matriz_filial.trim(),
        status: normalizarStatus(form.status),
        possui_deficiencia: normalizarPossuiDeficiencia(form.possui_deficiencia),
      });
    } catch (err) {
      const mensagem =
        err instanceof ErroCadastroColaborador
          ? err.message
          : 'Não foi possível salvar o colaborador.';
      setErro(mensagem);
      setAbaAtiva('contrato');
    } finally {
      setSalvando(false);
    }
  }

  function setCampo(chave: keyof Colaborador, valor: Colaborador[keyof Colaborador]) {
    setForm((prev) => ({ ...prev, [chave]: valor }));
  }

  function resolverDadosCargoParaFilial(cargo: Cargo, filial?: string) {
    const variante = filial ? cargo.variantes_por_filial?.[filial] : undefined;
    return {
      cbo: variante?.cbo || cargo.cbo,
      salario_base: variante?.salario_base ?? cargo.salario_base,
    };
  }

  function aplicarCargo(cargoId: string) {
    if (!cargoId) {
      setForm((prev) => ({ ...prev, cargo_id: '' }));
      return;
    }
    const cargo = cargos.find((c) => String(c.id) === cargoId);
    if (!cargo) return;
    setForm((prev) => {
      const { cbo, salario_base } = resolverDadosCargoParaFilial(cargo, prev.matriz_filial);
      return {
        ...prev,
        cargo_id: String(cargo.id),
        funcao: cargo.nome,
        cbo: cbo || prev.cbo,
        jornada: cargo.jornada || prev.jornada,
        salario: podeVerSalario ? (salario_base ?? prev.salario) : prev.salario,
      };
    });
  }

  function alterarFilial(novaFilial: string) {
    setForm((prev) => {
      const atualizado: Partial<Colaborador> = { ...prev, matriz_filial: novaFilial };
      if (prev.cargo_id) {
        const cargo = cargos.find((c) => String(c.id) === String(prev.cargo_id));
        if (cargo) {
          const variante = cargo.variantes_por_filial?.[novaFilial];
          if (variante) {
            if (variante.cbo) atualizado.cbo = variante.cbo;
            if (podeVerSalario && !erroFinanceiro && variante.salario_base !== undefined) {
              atualizado.salario = variante.salario_base;
            }
          }
        }
      }
      return atualizado;
    });
  }

  function alterarDataAdmissao(novaData: string) {
    setForm((prev) => {
      const atualizado: Partial<Colaborador> = { ...prev, data_admissao: novaData };
      if (!prev.fim_experiencia_1 && !prev.fim_experiencia_2) {
        const datas = calcularDatasExperiencia(novaData);
        if (datas) {
          atualizado.fim_experiencia_1 = datas.fim1;
          atualizado.fim_experiencia_2 = datas.fim2;
        }
      }
      return atualizado;
    });
  }

  function recalcularExperiencia() {
    const datas = calcularDatasExperiencia(form.data_admissao);
    if (!datas) return;
    setForm((prev) => ({
      ...prev,
      fim_experiencia_1: datas.fim1,
      fim_experiencia_2: datas.fim2,
    }));
  }

  async function consultarCep(valorCep: string) {
    const digitos = valorCep.replace(/\D/g, '');
    if (digitos.length !== 8) return;
    setBuscandoCep(true);
    setAvisoCep('');
    const resultado = await buscarEnderecoPorCep(digitos);
    setBuscandoCep(false);

    if (!resultado) {
      setAvisoCep('CEP não encontrado.');
      return;
    }

    setForm((prev) => ({
      ...prev,
      endereco: resultado.endereco || prev.endereco,
      bairro: resultado.bairro || prev.bairro,
      cidade: resultado.cidade || prev.cidade,
      uf_endereco: resultado.uf || prev.uf_endereco,
    }));
  }

  function adicionarNr() {
    const nomeLimpo = novaNrNome.trim().toUpperCase();
    if (!nomeLimpo || !novaNrValidade) return;
    setForm((prev) => ({
      ...prev,
      nrs: [...(prev.nrs || []), { nome: nomeLimpo, validade: novaNrValidade }],
    }));
    setNovaNrNome('');
    setNovaNrValidade('');
  }

  function removerNr(indice: number) {
    setForm((prev) => ({
      ...prev,
      nrs: (prev.nrs || []).filter((_, idx) => idx !== indice),
    }));
  }

  const cargoVinculado = Boolean(form.cargo_id);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/50 backdrop-blur-xs flex justify-center items-center p-4 animate-in fade-in">
      <div
        className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {colaboradorParaEditar
                ? podeEditar
                  ? 'Editar Colaborador'
                  : 'Ficha do Colaborador (Consulta)'
                : 'Novo Colaborador'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Gestão cadastral integral | RS Florestal
            </p>
          </div>
          <button
            onClick={aoFechar}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex border-b border-slate-200 bg-white px-4 overflow-x-auto text-xs font-medium text-slate-600 gap-1">
          {[
            { id: 'contrato', rotulo: 'Contrato', icone: Briefcase },
            { id: 'pessoal', rotulo: 'Pessoal', icone: User },
            { id: 'documentos', rotulo: 'Documentos', icone: FileText },
            { id: 'endereco', rotulo: 'Endereço', icone: MapPin },
            { id: 'banco', rotulo: 'Bancário', icone: CreditCard },
            { id: 'saude_epis', rotulo: 'Saúde, NRs & EPIs', icone: ShieldCheck },
          ].filter(({ id }) => id !== 'banco' || podeVerSalario).map(({ id, rotulo, icone: Icone }) => (
            <button
              type="button"
              key={id}
              onClick={() => setAbaAtiva(id as AbaForm)}
              className={`flex items-center gap-1.5 py-3 px-3 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${abaAtiva === id
                  ? 'border-emerald-600 text-emerald-700 font-semibold'
                  : 'border-transparent hover:text-slate-900'
                }`}
            >
              <Icone className="w-3.5 h-3.5" />
              {rotulo}
            </button>
          ))}
        </div>

        {/* Formulário com restrição nos inputs caso seja apenas leitor */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {erro && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-600">
              {erro}
            </div>
          )}

          <fieldset disabled={!podeEditar} className="contents">
            {abaAtiva === 'contrato' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Nome Completo *"
                  value={form.nome || ''}
                  onChange={(e) => setCampo('nome', e.target.value)}
                  required
                />
                <Input
                  label="CPF *"
                  value={form.cpf || ''}
                  onChange={(e) => setCampo('cpf', formatarCpf(e.target.value))}
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  required
                />
                <Input
                  label="Matrícula / Registro"
                  value={form.registro || ''}
                  onChange={(e) => setCampo('registro', e.target.value)}
                />
                <div className="flex flex-col gap-1 w-full">
                  <label className="text-sm font-medium text-slate-700">Cargo da tabela</label>
                  <select
                    value={form.cargo_id || ''}
                    onChange={(e) => aplicarCargo(e.target.value)}
                    className={classeSelect}
                  >
                    <option value="">Sem cargo vinculado</option>
                    {cargos.map((cargo) => (
                      <option key={cargo.id} value={String(cargo.id)}>
                        {cargo.nome}
                        {cargo.cbo ? ` · CBO ${cargo.cbo}` : ''}
                      </option>
                    ))}
                  </select>
                  {cargos.length === 0 && (
                    <span className="text-xs text-slate-500">
                      Cadastre cargos em Estrutura de Cargos para preenchimento automático.
                    </span>
                  )}
                </div>
                <Input
                  label="Função / Cargo"
                  value={form.funcao || ''}
                  onChange={(e) => setCampo('funcao', e.target.value)}
                  disabled={cargoVinculado || !podeEditar}
                />
                <Input
                  label="CBO"
                  value={form.cbo || ''}
                  onChange={(e) => setCampo('cbo', e.target.value)}
                  disabled={cargoVinculado || !podeEditar}
                />

                <div className="flex flex-col gap-1 w-full">
                  <label className="text-sm font-medium text-slate-700">Unidade / Filial *</label>
                  <select
                    value={form.matriz_filial || ''}
                    onChange={(e) => alterarFilial(e.target.value)}
                    className={classeSelect}
                    required
                  >
                    <option value="">Selecione a filial...</option>
                    {parametros.filiais
                      .filter((f) => podeVerTodasFiliais || temAcessoFilial(f))
                      .map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    {form.matriz_filial &&
                      !parametros.filiais
                        .filter((f) => podeVerTodasFiliais || temAcessoFilial(f))
                        .includes(form.matriz_filial) && (
                        <option value={form.matriz_filial}>{form.matriz_filial} (Legado)</option>
                      )}
                  </select>
                </div>

                <div className="flex flex-col gap-1 w-full">
                  <label className="text-sm font-medium text-slate-700">Grupo Operacional</label>
                  <select
                    value={form.grupo || ''}
                    onChange={(e) => setCampo('grupo', e.target.value)}
                    className={classeSelect}
                  >
                    <option value="">Selecione o grupo...</option>
                    {parametros.grupos.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                    {form.grupo && !parametros.grupos.includes(form.grupo) && (
                      <option value={form.grupo}>{form.grupo} (Legado)</option>
                    )}
                  </select>
                </div>

                <div className="flex flex-col gap-1 w-full">
                  <label className="text-sm font-medium text-slate-700">Equipe</label>
                  <select
                    value={form.equipe || ''}
                    onChange={(e) => setCampo('equipe', e.target.value)}
                    className={classeSelect}
                  >
                    <option value="">Selecione a equipe...</option>
                    {parametros.equipas.map((eq) => (
                      <option key={eq} value={eq}>{eq}</option>
                    ))}
                    {form.equipe && !parametros.equipas.includes(form.equipe) && (
                      <option value={form.equipe}>{form.equipe} (Legado)</option>
                    )}
                  </select>
                </div>

                <div className="flex flex-col gap-1 w-full">
                  <label className="text-sm font-medium text-slate-700">Situação / Status</label>
                  <select
                    value={normalizarStatus(form.status)}
                    onChange={(e) => setCampo('status', e.target.value as Colaborador['status'])}
                    className={classeSelect}
                  >
                    {STATUS_COLABORADOR.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>

                {podeVerSalario ? (
                  <Input
                    label="Salário Base (R$)"
                    type="number"
                    step="0.01"
                    placeholder="0,00"
                    value={form.salario ?? ''}
                    onChange={(e) =>
                      setCampo('salario', e.target.value ? Number(e.target.value) : null)
                    }
                    disabled={!podeEditar || erroFinanceiro}
                  />
                ) : (
                  <div className="flex flex-col justify-center p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Salário Base
                    </span>
                    <span className="text-xs text-slate-400 mt-0.5">
                      Informação restrita à gestão de RH.
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-1 w-full">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-700">Data Admissão</label>
                    {podeEditar && form.data_admissao && (
                      <button
                        type="button"
                        onClick={recalcularExperiencia}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                        title="Calcular 1º (45d) e 2º (90d) términos de experiência a partir da admissão"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        Calcular 45/90d
                      </button>
                    )}
                  </div>
                  <input
                    type="date"
                    value={form.data_admissao || ''}
                    onChange={(e) => alterarDataAdmissao(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                  />
                </div>
                <Input
                  label="Data Demissão"
                  type="date"
                  value={form.data_demissao || ''}
                  onChange={(e) => setCampo('data_demissao', e.target.value)}
                />
                <Input
                  label="Motivo Demissão"
                  value={form.motivo_demissao || ''}
                  onChange={(e) => setCampo('motivo_demissao', e.target.value)}
                />
                <Input
                  label="Fim Experiência 1"
                  type="date"
                  value={form.fim_experiencia_1 || ''}
                  onChange={(e) => setCampo('fim_experiencia_1', e.target.value)}
                />
                <Input
                  label="Fim Experiência 2"
                  type="date"
                  value={form.fim_experiencia_2 || ''}
                  onChange={(e) => setCampo('fim_experiencia_2', e.target.value)}
                />
                <Input
                  label="Limite de Férias (Período Concessivo)"
                  type="date"
                  value={form.limite_ferias || ''}
                  onChange={(e) => setCampo('limite_ferias', e.target.value)}
                />
                <Input
                  label="Jornada de Trabalho"
                  value={form.jornada || ''}
                  onChange={(e) => setCampo('jornada', e.target.value)}
                />
              </div>
            )}

            {abaAtiva === 'pessoal' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Data de Nascimento"
                  type="date"
                  value={form.data_nascimento || ''}
                  onChange={(e) => setCampo('data_nascimento', e.target.value)}
                />
                <Input
                  label="Sexo / Gênero"
                  value={form.sexo || ''}
                  onChange={(e) => setCampo('sexo', e.target.value)}
                />
                <Input
                  label="Estado Civil"
                  value={form.estado_civil || ''}
                  onChange={(e) => setCampo('estado_civil', e.target.value)}
                />
                <Input
                  label="Raça / Cor"
                  value={form.raca_cor || ''}
                  onChange={(e) => setCampo('raca_cor', e.target.value)}
                />
                <Input
                  label="Grau de Instrução"
                  value={form.grau_instrucao || ''}
                  onChange={(e) => setCampo('grau_instrucao', e.target.value)}
                />
                <Input
                  label="Nacionalidade"
                  value={form.nacionalidade || 'Brasileira'}
                  onChange={(e) => setCampo('nacionalidade', e.target.value)}
                />
                <Input
                  label="Naturalidade (Cidade)"
                  value={form.naturalidade || ''}
                  onChange={(e) => setCampo('naturalidade', e.target.value)}
                />
                <Input
                  label="UF Naturalidade"
                  maxLength={2}
                  value={form.uf_naturalidade || ''}
                  onChange={(e) => setCampo('uf_naturalidade', e.target.value.toUpperCase())}
                />
                <Input
                  label="Nome da Mãe"
                  value={form.nome_mae || ''}
                  onChange={(e) => setCampo('nome_mae', e.target.value)}
                  className="sm:col-span-2"
                />
                <Input
                  label="Nome do Pai"
                  value={form.nome_pai || ''}
                  onChange={(e) => setCampo('nome_pai', e.target.value)}
                  className="sm:col-span-2"
                />
              </div>
            )}

            {abaAtiva === 'documentos' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="CPF *"
                  value={form.cpf || ''}
                  onChange={(e) => setCampo('cpf', formatarCpf(e.target.value))}
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                />
                <Input
                  label="PIS / PASEP"
                  value={form.pis || ''}
                  onChange={(e) => setCampo('pis', formatarPis(e.target.value))}
                  inputMode="numeric"
                  placeholder="000.00000.00-0"
                />
                <Input
                  label="RG"
                  value={form.rg || ''}
                  onChange={(e) => setCampo('rg', e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="Órgão RG"
                    value={form.orgao_rg || ''}
                    onChange={(e) => setCampo('orgao_rg', e.target.value)}
                  />
                  <Input
                    label="UF RG"
                    maxLength={2}
                    value={form.uf_rg || ''}
                    onChange={(e) => setCampo('uf_rg', e.target.value.toUpperCase())}
                  />
                </div>
                <Input
                  label="Expedição RG"
                  type="date"
                  value={form.expedicao_rg || ''}
                  onChange={(e) => setCampo('expedicao_rg', e.target.value)}
                />
                <Input
                  label="CTPS Número"
                  value={form.ctps_numero || ''}
                  onChange={(e) => setCampo('ctps_numero', e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="CTPS Série"
                    value={form.ctps_serie || ''}
                    onChange={(e) => setCampo('ctps_serie', e.target.value)}
                  />
                  <Input
                    label="UF CTPS"
                    maxLength={2}
                    value={form.uf_ctps || ''}
                    onChange={(e) => setCampo('uf_ctps', e.target.value.toUpperCase())}
                  />
                </div>
                <Input
                  label="CNH"
                  value={form.cnh || ''}
                  onChange={(e) => setCampo('cnh', e.target.value)}
                />
                <Input
                  label="Categoria CNH"
                  value={form.categoria_cnh || ''}
                  onChange={(e) => setCampo('categoria_cnh', e.target.value)}
                />
                <Input
                  label="Título de Eleitor"
                  value={form.titulo_eleitor || ''}
                  onChange={(e) => setCampo('titulo_eleitor', e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="Zona"
                    value={form.zona_titulo || ''}
                    onChange={(e) => setCampo('zona_titulo', e.target.value)}
                  />
                  <Input
                    label="Seção"
                    value={form.secao_titulo || ''}
                    onChange={(e) => setCampo('secao_titulo', e.target.value)}
                  />
                </div>
                <Input
                  label="Certificado Reservista"
                  value={form.reservista || ''}
                  onChange={(e) => setCampo('reservista', e.target.value)}
                />
              </div>
            )}

            {abaAtiva === 'endereco' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1 w-full">
                  <label className="text-sm font-medium text-slate-700">CEP</label>
                  <div className="flex gap-2">
                    <input
                      value={form.cep || ''}
                      onChange={(e) => {
                        const formatado = formatarCep(e.target.value);
                        setCampo('cep', formatado);
                        setAvisoCep('');
                        if (formatado.replace(/\D/g, '').length === 8) {
                          void consultarCep(formatado);
                        }
                      }}
                      inputMode="numeric"
                      placeholder="00000-000"
                      className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
                    />
                    <button
                      type="button"
                      disabled={buscandoCep || (form.cep || '').replace(/\D/g, '').length !== 8}
                      onClick={() => void consultarCep(form.cep || '')}
                      className="h-10 px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      title="Buscar endereço pelo CEP (ViaCEP)"
                    >
                      <Search className="w-3.5 h-3.5" />
                      {buscandoCep ? '...' : 'Buscar'}
                    </button>
                  </div>
                  {avisoCep && <span className="text-xs text-amber-600">{avisoCep}</span>}
                </div>
                <Input
                  label="Logradouro / Endereço"
                  value={form.endereco || ''}
                  onChange={(e) => setCampo('endereco', e.target.value)}
                />
                <Input
                  label="Número"
                  value={form.numero || ''}
                  onChange={(e) => setCampo('numero', e.target.value)}
                />
                <Input
                  label="Complemento"
                  value={form.complemento || ''}
                  onChange={(e) => setCampo('complemento', e.target.value)}
                />
                <Input
                  label="Bairro"
                  value={form.bairro || ''}
                  onChange={(e) => setCampo('bairro', e.target.value)}
                />
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <Input
                      label="Cidade"
                      value={form.cidade || ''}
                      onChange={(e) => setCampo('cidade', e.target.value)}
                    />
                  </div>
                  <Input
                    label="UF"
                    maxLength={2}
                    value={form.uf_endereco || ''}
                    onChange={(e) => setCampo('uf_endereco', e.target.value.toUpperCase())}
                  />
                </div>
                <Input
                  label="Celular / WhatsApp"
                  value={form.celular || ''}
                  onChange={(e) => setCampo('celular', formatarTelefone(e.target.value))}
                  inputMode="tel"
                  placeholder="(00) 00000-0000"
                />
                <Input
                  label="Telefone Fixo"
                  value={form.telefone || ''}
                  onChange={(e) => setCampo('telefone', formatarTelefone(e.target.value))}
                  inputMode="tel"
                  placeholder="(00) 0000-0000"
                />
                <Input
                  label="E-mail"
                  type="email"
                  value={form.email || ''}
                  onChange={(e) => setCampo('email', e.target.value)}
                  className="sm:col-span-2"
                />
              </div>
            )}

            {abaAtiva === 'banco' && podeVerSalario && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Banco"
                  value={form.banco || ''}
                  onChange={(e) => setCampo('banco', e.target.value)}
                />
                <Input
                  label="Tipo de Conta"
                  placeholder="Ex: Corrente, Poupança, Salário"
                  value={form.tipo_conta || ''}
                  onChange={(e) => setCampo('tipo_conta', e.target.value)}
                />
                <Input
                  label="Agência"
                  value={form.agencia || ''}
                  onChange={(e) => setCampo('agencia', e.target.value)}
                />
                <Input
                  label="Número da Conta"
                  value={form.numero_conta || ''}
                  onChange={(e) => setCampo('numero_conta', e.target.value)}
                />
                <Input
                  label="Chave PIX"
                  value={form.chave_pix || ''}
                  onChange={(e) => setCampo('chave_pix', e.target.value)}
                  className="sm:col-span-2"
                />
              </div>
            )}

            {abaAtiva === 'saude_epis' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Vencimento do ASO (Exame Periódico)"
                    type="date"
                    value={form.vencimento_aso || ''}
                    onChange={(e) => setCampo('vencimento_aso', e.target.value)}
                  />
                  <Input
                    label="Tipo Sanguíneo"
                    placeholder="Ex: A+, O+, B-"
                    value={form.tipo_sanguineo || ''}
                    onChange={(e) => setCampo('tipo_sanguineo', e.target.value)}
                  />
                  <Input
                    label="Alergias Conhecidas"
                    value={form.alergia || ''}
                    onChange={(e) => setCampo('alergia', e.target.value)}
                    className="sm:col-span-2"
                  />
                  <div className="flex flex-col gap-1 w-full sm:col-span-2">
                    <label className="text-sm font-medium text-slate-700">
                      Pessoa com Deficiência (PCD)
                    </label>
                    <select
                      value={normalizarPossuiDeficiencia(form.possui_deficiencia) ? 'SIM' : 'NAO'}
                      onChange={(e) => {
                        const possui = e.target.value === 'SIM';
                        setForm((prev) => ({
                          ...prev,
                          possui_deficiencia: possui,
                          ...(possui ? {} : { descricao_deficiencia: '' }),
                        }));
                      }}
                      className={classeSelect}
                    >
                      <option value="NAO">Não</option>
                      <option value="SIM">Sim</option>
                    </select>
                  </div>
                  {normalizarPossuiDeficiencia(form.possui_deficiencia) && (
                    <Input
                      label="Descrição da Deficiência"
                      value={form.descricao_deficiencia || ''}
                      onChange={(e) => setCampo('descricao_deficiencia', e.target.value)}
                      className="sm:col-span-2"
                    />
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Certificados / Treinamentos (NRs)
                  </h4>

                  {podeEditar && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-6 flex flex-col gap-1">
                        <label className="text-xs font-medium text-slate-600">Norma / Treinamento</label>
                        <input
                          type="text"
                          list="sugestoes-nrs"
                          value={novaNrNome}
                          onChange={(e) => setNovaNrNome(e.target.value)}
                          placeholder="Ex: NR-31, NR-12 (Motosserra)..."
                          className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <datalist id="sugestoes-nrs">
                          <option value="NR-06 (EPI)" />
                          <option value="NR-11 (Operação de Máquinas)" />
                          <option value="NR-12 (Motosserra / Roçadeira)" />
                          <option value="NR-18 (Construção)" />
                          <option value="NR-31 (Segurança Rural / Florestal)" />
                          <option value="NR-35 (Trabalho em Altura)" />
                        </datalist>
                      </div>
                      <div className="sm:col-span-4 flex flex-col gap-1">
                        <label className="text-xs font-medium text-slate-600">Validade</label>
                        <input
                          type="date"
                          value={novaNrValidade}
                          onChange={(e) => setNovaNrValidade(e.target.value)}
                          className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Button
                          type="button"
                          onClick={adicionarNr}
                          disabled={!novaNrNome.trim() || !novaNrValidade}
                          className="w-full h-9 px-2 bg-slate-800 hover:bg-slate-900 text-xs"
                        >
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  )}

                  {(form.nrs || []).length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhuma NR cadastrada para este colaborador.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {(form.nrs || []).map((nr, idx) => (
                        <li
                          key={`${nr.nome}-${nr.validade}-${idx}`}
                          className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-800">{nr.nome}</span>
                            <span className="text-slate-500 ml-2">
                              Validade: {nr.validade.split('-').reverse().join('/')}
                            </span>
                          </div>
                          {podeEditar && (
                            <button
                              type="button"
                              onClick={() => removerNr(idx)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Remover NR"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200">
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                    Tamanhos de Uniforme / EPI
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Input
                      label="Camiseta"
                      placeholder="M, G, GG..."
                      value={form.camiseta || ''}
                      onChange={(e) => setCampo('camiseta', e.target.value)}
                    />
                    <Input
                      label="Calça"
                      placeholder="40, 42..."
                      value={form.calca || ''}
                      onChange={(e) => setCampo('calca', e.target.value)}
                    />
                    <Input
                      label="Sapato / Bota"
                      placeholder="41, 42..."
                      value={form.sapato || ''}
                      onChange={(e) => setCampo('sapato', e.target.value)}
                    />
                    <Input
                      label="Jaqueta"
                      placeholder="M, G..."
                      value={form.jaqueta || ''}
                      onChange={(e) => setCampo('jaqueta', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </fieldset>

          {/* Rodapé com botões de ação */}
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
            <Button type="button" variante="secondary" onClick={aoFechar}>
              {podeEditar ? 'Cancelar' : 'Fechar'}
            </Button>
            {podeEditar && (
              <Button type="submit" carregando={salvando} className="bg-emerald-600 hover:bg-emerald-700">
                Salvar Registro
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}