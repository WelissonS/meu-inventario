# Planejamento de implementações

Requisitos vivos: atualizar status por evidência e manter histórico das alterações em CONTINUIDADE.md. Ordem abaixo é proposta inicial baseada nas prioridades do proprietário; pedido específico mais recente prevalece.

## Web — prioridade imediata
- [x] Atualização por link com revisão e campos comerciais permitidos; proteger dados individuais.
- [x] Galeria de imagens, recomendação local de fundo branco e seleção manual. CI aprovado; entrega/aceitação real pendentes.
- [ ] Confirmar Pages/PWA no celular e testar links reais de lojas, incluindo foto principal publicitária, variantes, CORS, imagens inacessíveis, falta de dados, cancelamento, seleção manual e salvamento/reabertura. Verificar foto escolhida em backup; não armazenar galeria inteira. Melhorar extração/ranking quando falhar, sem inventar informações.
- [ ] Organizar inventário oficial pelo site, exportar backup verificável com fotos e dados completos quando proprietário solicitar; preservar origem.

## APK — estabilização
- [x] Estrutura Capacitor e compilação; build 0.8.103 distribuído em canal privado na execução histórica; componentes de conta/Drive/SQLite, atualização e interface implementados em trilha experimental.
- [x] Staging de diálogos/insets, foco do atualizador e espaçamento de categorias; CI 58/58 sem publicar.
- [ ] Resolver ditado/microfone em português: permissões, integração nativa, erros/cancelamento, offline; testar no aparelho.
- [ ] Rotação de foto remota e local, salvamento, orientação e fundo branco; não perder original sem confirmação.
- [ ] Caminho Drive legível e fiel à autorização drive.file; não solicitar acesso total por conveniência. Validação de login/renovação, conta trocada, pasta existente e subpastas Informações, Sincronização, Imagens, Backups, Assistente.
- [ ] Refinar ficha de produto, logos de fontes de pesquisa (SI5/Cosmos/OCR, verificar nomes e recursos existentes), ícone/som de notificações, layouts celular/tablet, modo claro/escuro. Verificar calendário/lembretes de 7/30 dias, permissões e reinício.
- [ ] Testar atualizador completo (oferta, recusa, progresso, verificação, arquivo já baixado, instalação/retomada, versão/assinatura), armazenamento e proteção antes/depois. Publicação somente expressamente autorizada.

## Dados, sincronização e backups
- [ ] Consolidar transações SQLite, filas duráveis, IDs estáveis, versionamento, hash, tombstones, reconciliação de envio incerto, conflito sem last-write-wins cego, limites e retenção. Reaproveitar módulos existentes; confirmar lacunas antes de reimplementar.
- [ ] Validar Google Drive entre dispositivos fictícios: primeira cópia, segunda cópia, offline, concorrência, conflito, retomada, sessão expirada, conta diferente, pastas duplicadas; preservar revisão local e não recarregar durante edição.
- [ ] Imagens locais privadas e sincronização por hash; backups versionados no Drive com cópia de proteção, prévia e restauração, exportação offline; medir espaço real e mostrar erros. Não copiar credenciais para backup/Drive.
- [ ] Planejar importação compatível do backup JSON/ZIP do site: primeiro fixtures; comparar IDs, produtos/unidades, lotes, validades, quantidades, consumo, histórico, fotos, notas, locais, categorias, preferências e campos desconhecidos. Contagens e hashes quando aplicáveis; cópia de segurança e rollback; não mesclar automaticamente. Dados reais somente com autorização.
- [ ] Testes reais em celular e tablet antes de tornar APK principal; manter PWA disponível durante transição.

## IA e serviços
- [ ] Sessão autenticada compatível com APK, sem dependência de cookies de terceiros; validar identidade, isolamento de conta e escopos; não enviar token Drive ao gateway.
- [ ] Chat, seleção de contexto, fotos/câmera, OCR/pesquisa e histórico opcional; validação humana de fichas e fontes. Não enviar inventário integral por padrão nem permitir IA escrever diretamente.
- [ ] Reaproveitar Gemini, Groq, OpenRouter, Workers AI, Tavily conforme contratos e disponibilidade reais; roteamento gratuito e limitadores de RPM/TPM/RPD/créditos, max_price zero, sem fallback pago. Confirmar cotas ao vivo quando necessário, sem chamadas artificiais ou contratação.
- [ ] Revisar recursos antigos D1/R2 e documentação técnica, não excluir sem autorização. Revisar faturamento apenas quando pertinente.
- [ ] Manual de recuperação/distribuição final, dependências/assinatura, política de atualização; autorização específica para release.

## Continuidade
- [x] Estrutura e protocolo de documentação em branch própria, com links no README da branch.
- [x] PR #1 integrado à main e seis arquivos conferidos em 6188eff94eb871743eca778d759cfb8704e81f7d; autorização específica concedida em 16/12/2026. Manter os quatro arquivos atualizados em cada mudança, inclusive trabalhos paralelos. Verificar PRs, conflitos e resultados reais. Não usar memória de uma conta como fonte única.

## Adendo de prioridade — 16/12/2026
- [x] Proprietário determinou foco Android; validação e atualização do site ficam adiadas, sem descarte do trabalho.
- [ ] Ditado: candidata de correção do foco transitório e mensagens de erro em staging; verificar CI e testar em aparelho. Depois rotação remota, caminho Drive, ficha e notificações. Release exige autorização.

## Adendo — rotação Android
- [x] CI e build debug da correção de ditado aprovados (49829472349); aparelho pendente.
- [ ] Rotação local/remota com prévia, desfazer e confirmação implementada em staging; validar CI e aparelho, incluindo CORS bloqueado e foto original mantida. Depois caminho Drive.

## Adendo — teste de rotação
- [ ] CI 49831487758 não concluída com êxito: 60/60 testes Node, mas timeout do teste CORS e build pulado. Harness HTTPS real local em nova revisão; aguardar evidência de CI e aparelho antes de marcar concluído.

## Adendo — Google Drive
- [x] Teste Chromium de rotação real aprovado em 49831948291.
- [ ] Caminho parcial/confirmado com escopo existente implementado em staging; conferir fixture Java, build e dispositivo. Não requer autorização mais ampla nem altera dados.

## Adendo — ficha de produto
- [ ] Ações diretas e informações de lote/código de barras implementadas em staging; validar CI e aparelho. Próximo: notificações.

## Adendo — notificações Android
- [x] Ficha de produto compilada e testada em CI 49833115457; teste em aparelho pendente.
- [ ] Recuperação de agendamento persistido, estado verificável, ícone e atalho de som/permissões implementados em staging; validar CI, reinício e entrega real. Próximo: IA e sincronização.

## Adendo — assistente Android
- [x] CI de notificações 49834607960 aprovada; aparelho pendente.
- [ ] Transferência nativa de rascunho e importação revisada implementadas, CI/aparelho pendentes.
- [ ] Contrato direto nativo entre autenticação e gateway, autorização de publicação, limites existentes e testes simulados/real autorizado; não confundir rascunho com chat direto.

## Adendo — autenticação de assistência
- [x] Transferência nativa validada em CI 49852120400 (aparelho pendente).
- [ ] Primeira camada de autenticação isolada implementada; validar CI, adaptador interno entre serviços, quotas e transporte nativo antes de qualquer deploy.

## Adendo — comunicação entre serviços
- [ ] Adaptador RPC e entrypoint nomeado em staging; verificar testes, configuração isolada, integração de quota e transporte nativo. Não alterar produção.

## Adendo — limitadores do assistente
- [ ] Núcleo OpenRouter compartilhado com adaptação de sessão nativa, testes fictícios de quota e reserva; conferir CI, transporte Android, configuração isolada e validação real autorizada.

## Adendo — transporte Android do assistente
- [ ] Transporte status/chat e validação nativa em staging; verificar CI, execução simulada, isolamento de cookies e bridge/UI antes de ativar.

## Adendo — bridge e interface do assistente
- [ ] Bridge nativa, UI e testes executáveis em staging; confirmar CI, teste de transporte isolado, configuração dos Workers e teste físico antes de ativar.

## Adendo — composição isolada dos servidores
- [ ] Corrigida asserção obsoleta; compositor e fixture ponta a ponta adicionados. Validar CI (incluindo JUnit), montagem dos Workers, cliente HTTP isolado e dispositivo antes de ativar.

## Adendo — configuração segura dos servidores
- [ ] Contrato de binding e limitação de autenticação em branch separada; validar CI, build de bundle e integração isolada. Não ativar produção.

## Adendo — pacote de pré-implantação
- [x] Testes de comunicação simulada e Android aprovados (49870597739 e 49870106073).
- [ ] Verificar build dos bundles, obter fonte completa do gateway, integração e isolamento HTTP; autorização de implantação e teste físico.

## Adendo — gateway existente
- [x] Build dos bundles aprovado; versão e âncoras do gateway ativo conferidas em leitura.
- [ ] Montador offline e testes novos; validar CI, ingresso protegido, isolamento HTTP e configuração antes de implantar.

## Adendo — ingresso nativo privado
- [x] Montador anterior aprovado em CI 49871643952.
- [ ] Ingresso pelo auth Worker + RPC privado do gateway preparado; verificar CI, binding real, transporte Android e candidato, sem alterar Access.

## Adendo — transporte HTTPS isolado
- [x] CI da comunicação privada 49872292251 aprovada.
- [ ] Endereço auth e cliente isolado implementados; validar CI/HTTPS loopback, candidato RPC real e implantação autorizada.

## 16/12/2026 — pré-validação runtime e candidato
- CI servidores 49872956819 aprovada; APK 49872956786 Node/Chromium/build aprovados, JUnit/assinatura em execução na consulta. Candidato real montado em memória via GET do código ativo, SHA-256 f5e1ec5a80f12f1cef3eed8608b4ba38518ef4df43951ff1e4f17bf995ef02cb (1.375.739 bytes), fetch público inalterado, export privado presente; não salvo ou implantado. Adicionado teste local workerd/Miniflare com bundles reais, RPC nomeado, D1 fictício e provedor/limiter simulados; bloqueio de rede externa, teste de Access, sessão revogada e quota/registro. Branch separada dev/v08-native-assistant-runtime para preservar CI APK. ASSISTANT-DEPLOY-GATE.md registra critérios e sequência após autorização. Nova CI runtime pendente; nenhuma ativação.

## 16/12/2026 — correção da validação runtime
- CI Android 49872956786 e servidores 49872956819 concluídas com sucesso (APK, JUnit HTTPS loopback e assinatura incluídos). Primeira CI workerd 49873607526 compilou os bundles, mas falhou antes das requisições: D1 exec rejeitou linha de comentário do schema.sql. Corrigido setup local para executar somente quatro CREATE existentes individualmente, sem mudar schema de produção; acrescentado teste de esgotamento real do contador técnico D1 e ausência de nova reserva de IA. Nova CI pendente. Não houve deploy, ativação ou geração real.

## 16/12/2026 — preparação do APK privado
- Autorização expressa para teste privado sem publicação oficial. Preparado build 0.8.104/1104 com gate ativado somente na cópia gerada em branch exclusiva, fonte padrão false, pacote/assinatura estável exigidos, mesmos mecanismos de persistência e limitadores. Workflow testa APK, protocolos, Chromium e JUnit antes de guardar APK/hash exclusivamente em rascunho privado, sem manifesto/alteração latest 0.8.103. Reserva versionCode 1104; versões posteriores devem superar. CI e rascunho ainda pendentes; não instalar antes de backup e verificação. Servidores ativados na etapa anterior, nenhuma conversa real. Próximo: verificar CI, draft, assinatura e hash; orientar backup e instalação sem desinstalação, testar sessão/status e primeira conversa gratuita consentida.

## 16/12/2026 — correção da compilação privada
- CI 49878296331 falhou durante resolução do classpath Gradle 8.13.0, com vários POMs Maven Central não localizados (Kotlin 2.2.0, ASM 9.8, Gson etc.). Verificação de protocolos, interface Chromium e preparação nativa passaram; JUnit, assinatura e armazenamento privado não executados. Causa externa transitória é hipótese, não confirmada. Latest personal-1103 intacto, nenhum APK 1104 disponível. Ajustado workflow para uma única nova tentativa de resolução com --refresh-dependencies, também em falha de classpath, sem mudar versões, repositórios, assinatura, código do app ou testes. Nova CI pendente. Não instalar ou publicar antes de sucesso, backup e conferência do rascunho.

## 16/12/2026 — conexão automática do assistente
- Melhoria UX após teste nativo aprovado: conexão de status automática ao entrar/selecionar modo remoto, single-flight, cache 30s e intervalo manual mínimo 5s, sem polling/geração; revalidação antes do envio se necessário, com proteção contra mudança de tela, rascunho ou modo. Falhas preservam rascunho pré-envio, informam sessão expirada/limite e impedem abertura implícita do navegador. Confirmação Java, transporte, quota e armazenamento inalterados. Testes VM e integração de código, CI staging sem assinatura privada ou publicação. CI pendente; teste físico depende de build privado autorizado.

## 16/12/2026 — preparação privada 0.8.105
- Autorizada preparação privada 0.8.105/1105, base 1d4753b95c038676029691fde44881edd0bcacd3. CI de staging 49933494207 aprovou protocolos, testes de conexão automática e Chromium; compilação nativa ainda em execução na última leitura. Novo workflow independente, restrito a dev/v08-native-assistant-private-105, repete todos os testes antes de assinatura estável e guarda APK/hash exclusivamente em rascunho privado private-assistant-test-1105, sem manifesto ou atualização de latest personal-1103. Gate true somente no Java gerado dessa branch; fonte padrão false. Mesmo pacote e armazenamento, sem alteração de servidor, quota, transportes ou inventário; mantém 0.8.104 e rascunho anterior. Reservado versionCode 1105; não reutilizar. Próximo: conferir os dois CIs, assinatura, hash, draft e latest; instalar somente após backup confirmado e como atualização sem desinstalar. Teste físico: abrir Assistente e verificar conexão automática sem enviar; depois validar consentimento/cancelamento, expiração, consulta local e contexto curto. Não publicar oficialmente.

## 16/12/2026 — renovação segura do assistente
- 0.8.105: conexão automática visual positiva; em 17/12 00:14:40Z três respostas HTTP 200, 905 tokens (394 da terceira); usuário relatou sessão expirada e seta sem ação. 00:21Z confirmou zero sessões ativas, três tentativas/905 tokens inalterados. Implementação isolada: renovar somente após vencimento local, mantendo identidade anterior cifrada como pista por até 24h (token expirado nunca enviado), nova credencial Google com nonce e verificação de proprietário já existentes; auto tentativa única por vencimento no processo, contas previamente autorizadas, sem novos escopos; rejeição remota/ logout limpa pista e exige ação explícita. Credential Manager pode solicitar interação. Botão Reconectar com Google no assistente; tentativa explícita isolada de envio, cache e single flight. Sem alteração de TTL, gateway, quotas, Drive ou estoque; consentimento de geração permanece. Testes estáticos/VM e JUnit da janela, CI staging sem distribuição; teste físico pendente. Versão 0.8.105 instalada continua inalterada.


## 16/12/2026 — aceite da renovação e versão privada 0.8.106
- [x] CI de staging da renovação (49941440453) aprovada.
- [ ] CI privada 0.8.106/1106 com assinatura estável, pacote, SHA-256 e rascunho privado; latest personal-1103 inalterado.
- [ ] Teste físico de renovação ao expirar, reconexão Google explícita quando necessária, bloqueio de conta divergente/revogação/logout, rascunho preservado, nenhuma geração duplicada, consentimento e limitadores mantidos. Backup e atualização sem desinstalação. Não consumir quotas artificialmente.


## 26/12/2026 — proteção de reconexão do assistente
- [x] 0.8.106 compilada/assinada; testes físicos relatados de chat, cancelamento, histórico e produtos offline e reconexão de rede. [ ] Confirmar CI do guard de reconexão e teste físico. [ ] Confirmar renovação após vencimento dentro da janela, login explícito após janela, conta incorreta/logout, sem repetição e sem consumo durante status; preservar quotas e dados. [ ] Sincronização, backup/restore e migração apenas em ambiente seguro com autorização.


## 26/12/2026 — preparação privada 0.8.107
- [x] CI de staging de reconexão 52054496336 aprovada. [ ] CI privada 0.8.107/1107, assinatura estável, SHA-256, pacote e rascunho privado; preservar latest personal-1103. [ ] Aceite físico de texto preservado, bloqueio remoto durante reconexão, consulta local, cancelamento, expiração e ausência de geração automática.


## 29/12/2026 — IA dedicada ao cadastro e quatro abas
- [x] 14 testes físicos da 0.8.107 relatados; [ ] CI e aceite físico das quatro abas e seção IA. [ ] Cofre de chaves pessoais por identidade Google (preferir segredo cifrado no backend, não texto em Drive, dados locais ou backups), autenticação persistente com renovação segura, adicionar/substituir/revogar e mostrar apenas status mascarado, isolamento, recuperação no novo aparelho. [ ] Interpretar cadastro via IA com estrutura restrita, pesquisa de produtos por fontes, revisão de campos/quantidades/validades antes de gravar; manter parser local e bases existentes, franquias e bloqueio gratuito. [ ] Sincronização e backup/restore fictícios. Chat genérico deixa de ser prioridade; nenhum dado apagado.


- 29/12: primeira CI 52556405478 falhou em um teste novo por extrair a definição histórica de fixNav em vez da última definição efetiva (ReferenceError: families is not defined no ambiente simulado). Ajustados apenas os seletores do teste e do Chromium para a última definição; resultado da nova CI pendente. Nenhuma mudança adicional no código funcional.


## 01/01/2027 — central IA, cofre local e prioridades
- CI anterior 52556713351 concluída com sucesso (quatro abas, Chromium, build e JUnit). Prioridades atualizadas pelo titular: manter uma só conta Google/Drive por ora; duas contas independentes futuras. Inspirar arquitetura no Libris apenas por leitura; nenhum código alterado nele. Foco IA por especialidade, chaves recuperáveis, cadastro por link (Mercado Livre não reconheceu produto; Boticário/drogarias são fluxo preferido), imagens de alta resolução e transparência branca, pesquisa por nome, código de barras, duplicidades e nota fiscal com revisão; nutrição adiada.
- Incremento: cofre local Android Keystore AES-GCM, AAD identidade Google verificada + provedor, arquivo atômico fora de backup, entrada em diálogo nativo com FLAG_SECURE; WebView recebe apenas estado e quatro últimos caracteres. Gemini, Groq, OpenRouter, Tavily, Exa, Firecrawl como candidatos, sem ativação, teste de chave ou chamada ao provedor. Sem gravação de inventário, mudança de autenticação, publicação ou consumo de IA. Falta recuperação multiaparelho cifrada, remoção/revogação, integração com limitadores/roteamento e testes físicos. Não confundir armazenamento local com chave validada. CI do novo incremento pendente.


## 01/01/2027 — política de identificação de produtos (APK)
- CI do cofre local b441936b105b0e91d4c2547ff64ff1f555eead6c, run 53239856058, aprovada integralmente: layout/protocolos, Chromium, compilação e JUnit. Sem teste físico nem release.
- Novo módulo product-policy.mjs: instruções específicas para compra, etiqueta, pesquisa, página de loja e seleção de imagem; contrato JSON com evidência textual verificável, dígito GTIN, campos desconhecidos omitidos, sem inferir quantidade/lote/validade, propostas sempre para revisão; IDs de imagens limitados aos fornecidos. Preparação para adaptadores futuros, não chamada real de IA. APK usa guardas locais: resultados de catálogo agrupados por título, marca, variante, tamanho normalizado e código em vez de só título; correspondência forte exige todos termos centrais e tamanho exato quando solicitado; rejeita nome genérico de loja/erro no cadastro por link e no fallback de slug. Não altera PWA, inventário, contas, chaves, gateway ou cotas. Testes fictícios de regras, criptografia anterior e ranking gerado. CI nova pendente. Mercado Livre real ainda não reproduzido sem URL.
- Próximo: confirmar CI, implementar recuperação cifrada e remoção local mediante confirmação, adaptadores com admissão de cotas central, integração de propostas com revisão do cadastro, fontes e fotos em resolução adequada. Contas independentes e nutrição continuam adiadas. Nenhum provedor novo ativado, nenhum acesso ao Libris ou dados reais nesta etapa.


## 01/01/2027 — candidato de recuperação cifrada por conta Google
- CI 53240361876 do SHA 98c545419d5b16b242b1af925e58f198a01adde9 concluída com sucesso integral (layout/protocolos, Chromium, build e JUnit). Sem teste físico.
- Implementado módulo isolado v08/auth/ai-vault-recovery.mjs: AES-256-GCM com IV aleatório, AAD titular/provedor/revisão, esquema técnico separado e CAS SQL, identidade autenticada pela sessão existente, origem HTTPS fixa, sem CORS/cookies, admissão de status existente, limites de corpo e respostas no-store. Candidato sem montagem; não aplicado esquema, segredo, autorização ou deploy. Criptografia em repouso no servidor, não E2EE; credencial recuperável por HTTPS nativo. Testes SQLite em memória e fixtures para recuperação, isolamento, adulteração via AAD, conflito concorrente, sessão inválida/expirada e limite. Planner por tarefa sem chamadas: purchase/label/research/page/image, filtra chaves armazenadas mas exige cota central, consentimento e bloqueia geração. Sem mudança de quotas, credenciais, Google Drive, dados, Libris, PWA ou release.
- Próxima etapa: CI e revisão, transporte nativo e integração com cofre local preservando chaves e conflitos; exclusão/revogação com tombstones, rotação/backup seguro do master e autorização específica antes de configurar/migrar/publicar; integração de provedores somente com reserva central e validação de modelo gratuito. Ver v08/auth/AI-VAULT-RECOVERY.md. Não há recuperação automática funcionando em aparelho ainda.

- Adendo: CI 53240822658 falhou por erro de sintaxe no adaptador SQLite fictício do teste (chave de fechamento ausente), antes de exercitar o cofre. Corrigido o teste com estrutura explícita; nova CI pendente. Não houve alteração do módulo funcional nem implantação.


## 01/01/2027 — integração nativa candidata da recuperação de chaves
- CI 53240923916 do SHA 80fdbee8fadde858a1bb0eccca3e36bf10e3f35e aprovada integralmente (inclui cofre remoto SQLite fictício, Chromium, APK e JUnit). Novo incremento Android: transporte HTTPS com host fixo, reutiliza cliente isolado sem cookies/redirecionamentos/retry, valida resposta/no-store/revisão, conserva bearer e chave dentro do nativo. Integração com cofre Android por identidade e fluxo explícito de sincronização, restaurar somente ausentes, publicar só revisão zero com confirmação, reconhecer iguais, sinalizar diferenças sem substituir. Gate AI_RECOVERY_RELEASED=false; botão oculto, nenhuma chamada remota nova na versão. Testes JUnit de coordenador e TLS loopback, CI pendente. Não é recuperação automática ativa; revogação, resolução de conflitos, rotação/backup e deploy ainda pendentes. Nenhum dado, credencial, Drive, Libris, PWA, quota ou release real modificado.

- Preparação da comunicação especializada: candidato isolado product-text-candidate.mjs, tarefas textuais purchase/research/page (somente evidência fornecida, sem pesquisa web ou imagem). Reusa exatamente createAssistantAuthIngress, RPC privado e núcleo OpenRouter metrado, limite de entrada de 1600 caracteres, consentimento e validação de evidências. Não cria contador, modelo ou transportador pago; não usa chave pessoal ainda. Flag V08_PRODUCT_AI_ENABLED, nenhuma rota montada. Teste de integração com núcleo de fixture real, transporte fictício, bloqueios de cota/reserva/armazenamento/sessão/consentimento e filtragem de resposta. Outros provedores, fotos, revogação e recuperação automática ainda pendentes. CI anterior do incremento nativo 53241323792 tinha testes Node aprovados; novo commit inicia CI conjunta, sem publicação.


## 01/01/2027 — recuperação automática candidata por sessão
- GET all no candidato de cofre retorna somente seis registros permitidos, com a mesma admissão de status e verificação de sessão antes/depois, sem alteração de schema, sem escrita. Android valida integralmente o lote, só recupera registros locais ausentes, não publica nem substitui. Gatilho após resposta de identidade verificada, em primeiro plano, uma tentativa por identidade/prazo de sessão por processo; respeita lock de operações nativas e confirma sessão antes/depois; erro não inicia retry. Flag AI_RECOVERY_RELEASED continua false, nenhuma rota montada. Status mascarado; revogação, conflitos de edição e testes reais ainda pendentes. CI 53241481018 tinha testes Node/Chromium aprovados, build em execução na auditoria; nova CI conjunta será verificada. Sem mudança de quotas, dados reais, credenciais, Drive, Libris, produção ou release.


## 01/01/2027 — recuperação aprovada e pesquisa Tavily candidata
- CI 53241830443 do SHA 1da8d1815c79e65c873bfae2e0d604b307018f0f aprovada integralmente (Node, Chromium, APK, JUnit). Recuperação automática permanece desativada. Titular reafirmou arquitetura offline-first: APK/SQLite local, Google identidade, Drive arquivos/fotos/backups, Cloudflare apenas autenticação auxiliar, gateway e cotas; cofre remoto técnico candidato, sem migração de dados pessoais para Cloudflare.
- Leitura somente do código Worker ativo .155 confirmou meteredGemini (precontagem e gates), groqTest (reserva e rate limits, benchmark fixo), tavilyTest (reserva, cota externa e reconciliação). Novo product-lookup-candidate.mjs: ingresso autenticado e RPC privado candidato, somente nome e identidade/EAN, confirmação, reutilização obrigatória do handler Tavily existente + admissão de armazenamento, exatamente uma chamada, exige crédito 1 e cota verificada, retorna apenas fontes para revisão. Sem contador paralelo, URL livre, ingredientes, chamada real, chave pessoal ou ativação. Testes simulados do contrato, não prova do núcleo real em produção. Falta composição revisada com núcleo existente e binding, Android/UI de pesquisa e integração Gemini/Groq (não trocar benchmark nem desviar limitadores), Exa/Firecrawl sem liberação. Revogação, gestão do master, configuração de cofre e autorização explícita antes de deploy continuam pendentes. Nenhum dado, credencial, Drive, Libris, main ou infraestrutura alterado. CI nova pendente.


## 01/01/2027 — Gemini e Groq: adaptação dos núcleos existentes
- CI 53243229613 (1bca97fc8e02bb5fcd6b1b9e4efce432c713bb3f) aprovada integralmente, incluindo APK/JUnit. Tavily candidato, não ativo.
- Novo adapt-groq-text-core.mjs: transformação isolada com âncoras da versão .155, extrai trecho metrado do benchmark Groq para função compartilhada, preservando SQL, modelo, timeout, recibos/rate limits e benchmark; não salva benchmark na tarefa de produto. Teste com fixture sintética, sem aplicar transformação ao Worker ativo. metered-product-candidate.mjs encaminha texto ao meteredGemini existente ou núcleo Groq adaptado, com consentimento, sessão privada, admissão de armazenamento, verificação server-side de plano gratuito sem overage e cota da mesma credencial (verificador ainda não implementado), evidências e revisão. Sem essa verificação, bloqueia antes do núcleo. Nenhum novo contador, fallback pago, retry, chave pessoal, rota montada ou deploy. Modelos são os configurados no código .155, não confirmação de disponibilidade/custo atual. CI pendente. Falta composição real, verificador confiável de plano/cota, transporte/UI Android, imagens e testes reais autorizados. Arquitetura local/Drive, dados, credenciais, Libris e limites preservados.


## 01/01/2027 — integração de interface de cadastro candidata
- CI 53243584143 do SHA 5ec4821441127592645eb70601ce97ce23948059 aprovou Node, Chromium, build e JUnit na última leitura (etapa final do workflow ainda em execução). Overlay APK acrescenta painel complementar recolhido em pesquisa por nome sem correspondência forte, assistente de cadastro por texto e falha de leitura de link (texto comercial colado explicitamente). Mantém handlers locais, sem envio automático, sem inventário anexado, sem gravação e sem alterar a PWA. Transporte nativo candidato para rotas OpenRouter interpretação e Tavily pesquisa, sessão existente, TLS fixo, consentimento nativo com prévia, payload limitado, resposta allowlist para revisão; sem retry/fallback pago. Gates PRODUCT_TEXT_RELEASED/PRODUCT_LOOKUP_RELEASED=false, botão desabilitado; Gemini/Groq informativos até composição/verificação de cota. Não integra fotos nem aplica sugestões automaticamente; ainda é necessário conectar rotas privadas, confirmar cotas e testes físicos. Testes Node e JUnit novos, CI pendente. Sem dados, credenciais, Drive, Libris, limite, produção ou release modificados.

- Adendo: CI 53243984600 falhou em testes isolados de layout porque o fixture não possui drawSA05/voicePage/pagDraw0612. Inicialização agora protege a ausência desses handlers (app completo os possui). Acrescentado teste Chromium com ponte fictícia: bloqueio, confirmação/cancelamento, payload mínimo e renderização de texto não confiável sem HTML; limita entrada pesquisa a 100 e melhora quebra de texto. Nova CI pendente; sem alteração de serviço ou dados.


## 01/01/2027 — interface aprovada e galeria de links APK
- CI 53244124348 (0c9dafb89c08a0e189a0e1a13f311622c6aee2a6) aprovada integralmente, Node, Chromium, APK, JUnit. Integrações remotas ainda desativadas.
- Galeria APK antes ausente (web possui implementação independente); novo link-photo-policy.mjs extrai imagens do objeto Product exato, srcset/zoom de galeria com alt exato, VTEX somente SKU único, limita a 12 HTTPS deduplicadas, sem nova busca/provedor. Painel recolhido, somente após abrir carrega imagens; mostra dimensão real, sugere por fundo branco/transparência e resolução quando CORS permite, escolha manual preserva foto atual se falhar. JPEG local até 1200 px sem upscale, fundo branco, teto ~256 KiB por imagem; selecionada entra no fluxo existente de confirmação, sem gravar galeria inteira. Valida dígito GTIN em cadastro por link. Testes fictícios de variantes, canvas e srcset; CI pendente. Não resolve todos sites/variações, Markdown sem galeria adicional, limite antigo 480 px permanece fora da nova seleção, CORS pode impedir cópia. Sem reprodução real do link Mercado Livre. Não houve novas chamadas de IA nem mudanças em produção, Drive, credenciais, dados, limites, Libris ou PWA. Próxima: verificar CI, testar galeria completa com fixtures, compor rotas privadas e revisar cotas e autorização de ativação; sem liberação automática.


## 01/01/2027 — candidata privada 0.8.108 e integração de rotas
- CI 53244494138 (dc90b2709e631281aca2a009b02342042d860484) aprovada integralmente. Adiciona teste Chromium loopback da galeria: recolhida sem carregar, não escolhe automaticamente, bloqueio CORS mantém foto, seleção explícita produz JPEG limitado. Composição candidata de rotas exatas de interpretação, pesquisa e cofre em product-auth-composition-candidate.mjs, gate adicional de release, legado preservado e sem fallback; não é entrypoint ativo, falta binding Tavily real, verificação de planos Gemini/Groq, revogação e autorização de schema/segredo/deploy. Nenhuma chamada de IA.
- Preparação da 0.8.108 (1108) somente staging, versão fixada por flag exclusiva de branch, verifica gates false e package/version; assinatura debug não instalável sobre versão privada assinada. Repositório de código público: nenhum APK exposto, nenhum release/draft criado. Guia v08/update/PRIVATE-PRODUCT-108.md descreve assinatura estável, canal privado e testes de aceite. Autorização específica para distribuição e CI aprovada antes de disponibilizar. Dados, credenciais, Drive, Libris, PWA, limites e canal personal-1103 preservados. CI nova pendente; não afirmar versão pronta.


## 01/01/2027 — feedback físico 0.8.108 e primeira revisão da central
- Titular confirmou instalação, inventário preservado e navegação de quatro abas; prints evidenciam vão inferior, central duplicada, verificação manual e botões de sync desabilitados visíveis. Novo incremento APK: grupo único Pesquisa e inteligência artificial, mantém rota de catálogos/OCR dentro da central; fichas individuais com logotipos locais dos seis provedores (Groq/Exa/Firecrawl de assets MIT já registrados no Libris; aviso de licença LobeHub existente), especialidade, tutorial e links oficiais, nome copiável, estado local e campos de consumo não verificados. Verifica chaves automaticamente ao abrir/retomar, sem consultar IA; entrada de chave com Colar nativo, protegida e sem bridge plaintext. Sem falsa validação/uso e sem sync manual nesta UI enquanto cofre remoto bloqueado. Corrige duplicação de inset inferior no CSS, testes de geometria e grupo atualizados. Google permanece com sessão temporária e recuperação de conta ainda a revisar; nenhum aumento de TTL, nenhum deploy ou alteração de credenciais. Logos de catálogos, teste real de chaves, consumo por chave, remoção/revogação, sincronização automática e persistência de login ainda pendentes. Tutoriais baseados em documentação pública; não garantem plano gratuito. CI pendente. Sem mudança de dados, Drive, Libris, produção, canal oficial ou release.

- Segundo incremento: separa identidade lembrada (registro criptografado no noBackupFilesDir, sem bearer expirado quando possível) da sessão temporária. Mantém prazo de sessão e janela antiga de 24h do assistente; conta pode tentar reautenticação da identidade anterior mesmo após esse prazo, somente com nonce novo, conta previamente autorizada, subject/email iguais e verificação do servidor; uma tentativa por prazo de sessão/processo, somente primeiro plano, sem lançamento explícito de login ou consentimento interativo. Rejeição do bearer e logout mantêm limpeza existente. UI distingue conta lembrada de sessão confirmada, verifica ao retomar/online, cofre verifica ao abrir. Não garante login silencioso sempre: Google pode exigir interação, armazenamento seguro pode falhar, cota ou rede pode bloquear. Testes estáticos/JUnit e Chromium de painel fictício acrescentados. Não altera TTL, scopes, quotas, Drive real, credenciais, dados ou serviços implantados. CI conjunta pendente.


## 01/01/2027 — validação da renovação e candidata 0.8.109
- CI 53248445186 (b441f54741318dbc43cb55ff16bf50d21fb16dfb) aprovada integralmente (Node, Chromium, build e JUnit). Ainda falta teste físico do login Google e renovação após expiração.
- Candidata: ícones oficiais Open Food Facts/Beauty/Products Facts do repositório de design, árvore 0623a6c21875e0a9dfc093f85e477cd0208f0e8d, SVG local em data URI e ficha de catálogos sem alterar handlers nem tokens existentes. Proveniência e pendência de licença explícita registrada em v08/layout/CATALOG-BRANDS.md. SI5/Cosmos/OCR/Anvisa/UPCitemdb mantêm identificação textual/ícones funcionais até asset de marca verificado.
- Adicionada remoção local de chave por confirmação nativa, verificação da mesma conta e pós-condição missing; bloqueada se cofre remoto liberado, pois tombstone/revogação distribuída ainda não existe. Não remove chave no provedor nem produtos; nenhuma chave real removida nesta tarefa. UI diferencia chave guardada de validada, ação Testar e ligar bloqueada até integração e cotas. Testes de UI fictícia de cancelar/remover e proteção estática. Versão de staging passa a 0.8.109/1109, sem distribuição ou assinatura estável. CI pendente. Próxima ação: conferir CI, revisar marcas restantes e permissões, cotas e teste/ativação, revogação remota e sincronização automática; autorização específica para eventual draft privado. Nenhum deploy, chamada IA, alteração de dados, credenciais, Drive, Libris, quotas, main ou canal oficial.
