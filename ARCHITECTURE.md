# ARCHITECTURE.md — Sistema RH (RS Florestal)

Guia técnico de referência rápida sobre a arquitetura, decisões que devem ser preservadas, correções prioritárias e próximos passos do projeto.

---

## 1. Visão Geral e Stack

### Objetivo
Sistema interno de Gestão de Pessoas da **RS Florestal** para controle cadastral, contratual, documental, financeiro/bancário e de uniformes/EPIs do efetivo (~588 colaboradores distribuídos entre unidades/filiais), incluindo exportação para Excel e emissão de Ficha Cadastral A4 (impressão/PDF) para contabilidade.

### Stack Atual
- **Frontend**: Next.js `16.5.1` em modo estático (`output: "export"` e `images.unoptimized: true` em `next.config.ts`), React `19.3.0`, TypeScript `5`.
- **Estilização & Ícones**: Tailwind CSS `^4.3.3` (`@tailwindcss/postcss`, `@tailwindcss/turbopack`, `@import "tailwindcss"` em `src/app/globals.css`) e `lucide-react` `^1.52.0`.
- **Backend / BaaS**: Firebase (`^13.5.0` no cliente) — Authentication (e-mail e senha), Cloud Firestore (`firestore.rules`) e Firebase Hosting servindo `out/` (`firebase.json`).
- **Exportação & Impressão**: Planilhas `.xlsx` geradas no cliente via `exceljs` (`^4.4.0`) com cabeçalho estilizado, filtro automático e formatação monetária; Ficha Cadastral A4 via HTML/CSS com `window.print()`.

### Mapa do Repositório
- **`src/app/`**
  - `layout.tsx`: Layout raiz envolvendo a aplicação com `AuthProvider`.
  - `login/page.tsx`: Autenticação por e-mail e senha.
  - `page.tsx`: Dashboard com contadores de efetivo, alertas de vencimento de experiência (próximos 15 dias) e aniversariantes do mês.
  - `colaboradores/page.tsx`: Listagem paginada (15 itens/página), busca, filtro por status, sincronização manual/automática, exportação `.xlsx` e orquestração dos modais.
  - `cargos/page.tsx`: Listagem, busca, criação e edição de cargos (`nome`, `cbo`, `jornada`, `salario_base`, `descricao`).
  - `parametros/page.tsx`: Manutenção das listas de preenchimento (`filiais`, `grupos`, `equipas`) em `configuracoes/parametros_rh`.
- **`src/components/`**
  - `auth/ProtectedRoute.tsx`: Guard unificado de sessão e permissão por perfil (`admin`, `rh_gestor`, `leitor`).
  - `colaboradores/`: `FiltrosColaboradores.tsx`, `TabelaColaboradores.tsx`, `StatusBadge.tsx`, `ModalColaborador.tsx` (drawer de visualização em 6 abas), `FormColaboradorModal.tsx` (modal de criação/edição em 6 abas) e `ModalStatusRapido.tsx` (alteração rápida de situação e desligamento).
  - `layout/Navbar.tsx` e `ui/` (`Button.tsx`, `Card.tsx`, `Input.tsx`).
- **`src/contexts/AuthContext.tsx`**: Sessão global (`user`, `perfil`, `carregando`, `logout`, `temPermissao`, `temAcessoFilial`, `podeVerTodasFiliais`, `filiaisPermitidas`).
- **`src/services/`**
  - `firebase.ts`: Inicialização única de App, Auth e Firestore a partir de `NEXT_PUBLIC_FIREBASE_*`.
  - `authService.ts`: Login, logout, leitura/cache de perfil em `/usuarios/{uid}` e observadores de sessão.
  - `colaboradoresService.ts`: Leitura escopada por filial (lotes `in` de até 10 valores), cache em memória, validação de CPF e gravação separando dados públicos dos financeiros.
  - `financeiroService.ts`: Separação, leitura unitária ou em lotes (blocos de 25) e escrita em `/colaboradores/{id}/privado/financeiro`.
  - `cargosService.ts`: Listagem e gravação (`merge: true`) em `/cargos` com cache em memória.
  - `parametrosService.ts`: Leitura e gravação em `/configuracoes/parametros_rh` com cache em memória.
  - `excelService.ts`: Exportação `.xlsx` via `exceljs` omitindo colunas salariais/bancárias quando não há permissão financeira.
  - `impressaoFichaService.ts`: Geração de HTML A4 da Ficha Cadastral e disparo de impressão.
  - `cepService.ts`: Consulta de endereço por CEP via API pública ViaCEP.
- **`src/lib/` e `src/types/`**: Normalização e validação de CPF/status/PCD e formatadores de data/moeda (`src/lib/colaborador.ts`) e interfaces (`colaborador.ts`, `cargo.ts`, `usuario.ts`).
- **`scripts/`** *(ignorado no `.gitignore`)*: Scripts locais de extração de `.xls` (`extrairPlanilhas.py`) e carga/migração no Firestore (`importarBackup.mjs`, `atualizarBaseSegura.mjs`, `migrarFinanceiro.mjs`).

---

## 2. Pilares Arquiteturais e Regras que Devem Ser Preservadas

1. **SPA Estática Pura (`output: "export"`)**
   - O deploy é feito no Firebase Hosting servindo apenas arquivos estáticos de `out/`.
   - **Não** introduzir Route Handlers (`app/api/*`), Server Actions, middleware SSR, `cookies()`/`headers()` de servidor ou dependências Node-only no código de `src/`.
2. **RBAC Negado por Padrão + Escopo Estrito por Filial**
   - O acesso depende de usuário autenticado **e** documento existente com `ativo == true` em `/usuarios/{uid}`.
   - Perfis em `firestore.rules`:
     - `admin`: leitura/escrita total, gestão de `/usuarios`, escrita em `/cargos` e `/configuracoes`, exclusão em `/colaboradores`.
     - `rh_gestor`: leitura/escrita de colaboradores e subcoleção `privado` dentro de `filiais_permitidas`; leitura em `/cargos`.
     - `leitor`: somente leitura dos dados não financeiros dos colaboradores em `filiais_permitidas`.
   - Somente `admin` ou perfis com `'TODAS'` em `filiais_permitidas` acessam toda a base; `filiais_permitidas` vazio resulta em zero registros visíveis. Qualquer query no cliente precisa respeitar o filtro por `matriz_filial` exigido por `filialOk(...)` nas regras do Firestore.
3. **Segregação Física de Dados Financeiros e Bancários**
   - Os campos `salario`, `banco`, `agencia`, `numero_conta`, `tipo_conta` e `chave_pix` **nunca** devem ir para o documento principal `/colaboradores/{id}`, nem trafegar para perfis `leitor` em telas, planilhas `.xlsx` ou PDF. Eles residem exclusivamente em `/colaboradores/{id}/privado/financeiro`.
   - Ao cadastrar um colaborador novo, o documento pai `/colaboradores/{id}` (com `matriz_filial`) deve ser gravado **antes** de `/colaboradores/{id}/privado/financeiro`, pois as regras da subcoleção consultam `matriz_filial` via `get()` no documento pai.
4. **Economia de Leituras no Firestore (Cache em Memória)**
   - Os services mantêm cache em memória durante a sessão, com atualização local após gravação e sincronização explícita sob demanda (ou a cada 60 min na listagem).
   - Todo cache em memória deve ser invalidado no `logout` e na troca de `uid` para evitar vazamento de dados entre sessões na mesma aba.
5. **Proteção de Dados Pessoais (LGPD) e Isolamento de Scripts**
   - `/scripts/` e `.env*` devem permanecer no `.gitignore` por conterem credenciais locais e planilhas/backups com dados pessoais reais (CPF, endereço, salário, dados bancários).

---

## 3. Backlog de Correções Prioritárias (Checklist)

### Bugs Funcionais
- [x] **Falso positivo generalizado de PCD (`possui_deficiencia`)**: Normalizado via `normalizarPossuiDeficiencia` na leitura, ficha, PDF e formulário, com seletor dedicado no cadastro (`src/lib/colaborador.ts`, `src/services/colaboradoresService.ts`, `src/components/colaboradores/ModalColaborador.tsx`, `src/services/impressaoFichaService.ts`, `src/components/colaboradores/FormColaboradorModal.tsx`).
- [x] **Campos de CTPS incompletos no formulário**: Adicionados inputs próprios para `ctps_serie` e `uf_ctps` na aba Documentos (`src/components/colaboradores/FormColaboradorModal.tsx`).
- [x] **Ordenação restrita à página atual**: Ordenação movida para `colaboradores/page.tsx` sobre a lista filtrada antes da paginação e refletida na exportação Excel (`src/app/colaboradores/page.tsx`, `src/components/colaboradores/TabelaColaboradores.tsx`).
- [x] **Impossibilidade de limpar salário ou piso salarial**: Campos limpos agora gravam `deleteField()` no Firestore sem sobrescrever quando há erro de carga financeira (`src/services/financeiroService.ts`, `src/services/cargosService.ts`, `src/components/colaboradores/FormColaboradorModal.tsx`, `src/app/cargos/page.tsx`).
- [x] **Fluxo quebrado para usuário inativo ou sem perfil em `/usuarios`**: Login e monitoramento de sessão agora fazem `signOut` e exibem aviso de acesso negado quando não há perfil ativo (`src/app/login/page.tsx`, `src/services/authService.ts`).
- [ ] **Unicidade global de CPF entre filiais** *(parcial)*: `matriz_filial` agora é obrigatória e filtrada pelo escopo do usuário no cadastro (`FormColaboradorModal.tsx`, `colaboradoresService.ts`); resta definir estratégia para impedir CPF duplicado entre filiais distintas quando um `rh_gestor` tem escopo restrito.
- [x] **Contagem e aniversariantes no Dashboard ignoram `FÉRIAS` e `AFASTADO`**: Adicionado card de Férias/Afastados fechando a soma com o total e incluídos colaboradores não inativos nos aniversariantes (`src/app/page.tsx`).

### Segurança & LGPD
- [x] **XSS armazenado na impressão da Ficha Cadastral**: Todos os valores interpolados na ficha A4 são escapados contra HTML antes de `printWindow.document.write(html)` (`src/services/impressaoFichaService.ts`).
- [x] **Alinhamento de RBAC entre interface e `firestore.rules`**: Card de `/cargos` ocultado para `leitor` no Dashboard; `/cargos` visível em modo leitura para `rh_gestor` e edição apenas para `admin`; `/parametros` restrito a `admin` via `useAuth` (`src/app/page.tsx`, `src/components/layout/Navbar.tsx`, `src/app/cargos/page.tsx`, `src/app/parametros/page.tsx`).
- [x] **Limpeza completa de caches na troca de sessão/logout**: `cacheCargos` e `cacheParametros` agora são limpos junto com `cacheColaboradores` no logout e troca de `uid` (`src/contexts/AuthContext.tsx`, `src/services/cargosService.ts`, `src/services/parametrosService.ts`).
- [x] **Bloqueio de campos financeiros no documento principal via regras**: Adicionada verificação `semCamposFinanceiros` em `create`/`update` de `/colaboradores/{id}` (`firestore.rules` — publicar com `firebase deploy --only firestore:rules`).
- [ ] **Higiene de credenciais e dumps locais (LGPD)**: Migrar scripts de carga para `firebase-admin` (removendo `IMPORT_EMAIL`/`IMPORT_PASSWORD` em texto puro do `.env.local`) e proteger/remover backups locais com PII em `scripts/`.

### Dívida Técnica / Código Legado
- [x] **Corrigir ESLint quebrado (`npm run lint`)**: Atualizado `eslint-config-next` para `16.5.1` (alinhado ao `next` `16.5.1`), ignorado `scripts/**` em `eslint.config.mjs` e corrigidos os apontamentos de `react-hooks/set-state-in-effect` (React 19) (`package.json`, `eslint.config.mjs`).
- [x] **Atualizar dependências defasadas/vulneráveis**: `firebase` atualizado para `^13.5.0` e `xlsx` substituído por `exceljs` (`^4.4.0`) com formatação de cabeçalho, filtro e moeda (`package.json`, `src/services/excelService.ts`).
- [x] **Remover código morto e resíduos de configuração**: Removidos `src/services/dashboardService.ts`, `tailwind.config.ts` e `monitorarSessao` não utilizada.
- [x] **Unificar proteção de rotas e navegação**: Criado `src/components/auth/ProtectedRoute.tsx` com `useAuth`, padronizado uso de `router.replace` em login e logout (`src/app/**`, `src/components/layout/Navbar.tsx`).
- [x] **Centralizar formatadores e gravar metadados de auditoria**: Unificados `formatarDataBR`, `formatarMoedaBR` e `formatarCpf` em `src/lib/colaborador.ts` e preenchidos `criado_em`/`atualizado_em` em `salvarColaborador` (`src/lib/colaborador.ts`, `src/services/colaboradoresService.ts`).
- [x] **Substituir `alert()` nativo**: Trocado por banner visual integrado de sucesso/erro (`src/app/parametros/page.tsx`).

---

## 4. Roadmap de Evolução (Checklist)

- [ ] **Gestão de Usuários e Permissões (Admin)**: Tela administrativa para criar/editar perfis em `/usuarios/{uid}` (`role`, `ativo`, `filiais_permitidas`) sem depender do console do Firebase.
- [x] **Filtros Operacionais Avançados e UX de Cadastro**: Filtros por Unidade/Filial, Grupo Operacional, Equipe e Função (refletidos na listagem e na exportação); autopreenchimento de endereço por CEP (ViaCEP); cálculo automático de experiência (45/90 dias); máscaras de telefone/PIS/CEP; suporte na UI às `variantes_por_filial` de cargos (`FiltrosColaboradores.tsx`, `colaboradores/page.tsx`, `FormColaboradorModal.tsx`, `cepService.ts`).
- [ ] **Histórico / Linha do Tempo do Colaborador**: Registro auditável de movimentações (alterações de cargo, salário, filial/equipe, férias/afastamentos, autor e data).
- [x] **Alertas de Vencimentos Operacionais (ASO, Férias e NRs)**: Cadastro de `vencimento_aso`, `limite_ferias` e lista de certificados `nrs` no colaborador (formulário, ficha e PDF) com painel de alertas filtrável no Dashboard para itens vencidos ou a vencer em 30 dias (`colaborador.ts`, `FormColaboradorModal.tsx`, `ModalColaborador.tsx`, `impressaoFichaService.ts`, `page.tsx`).
- [ ] **Controle de Entrega de Uniformes e EPIs**: Registro de entregas (item, CA, quantidade, data) e emissão de Ficha de Entrega de EPI em PDF para assinatura.
- [ ] **Cadastro de Dependentes**: Aba de dependentes (nome, CPF, nascimento, parentesco) integrada à Ficha Cadastral PDF para contabilidade/eSocial.
- [x] **Indicadores Gerenciais no Dashboard**: Efetivo ativo por unidade/filial, movimentações dos últimos 6 meses (admissões × desligamentos) e top motivos de desligamento calculados em memória sem leituras extras no Firestore (`src/app/page.tsx`).
- [ ] **Dossiê Digital / Anexos (Firebase Storage)** *(adiado por decisão atual — sem uso de Firebase Storage por enquanto)*.

### Ideias e Prioridades Adicionais (A definir)
- *Espaço reservado para registrar as ideias e prioridades definidas pelo dono do projeto.*
