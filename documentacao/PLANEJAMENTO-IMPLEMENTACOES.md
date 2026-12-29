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

- Referência funcional: [57b69c5](https://github.com/WelissonS/meu-inventario/commit/57b69c5e734fb1fdd9def03db6547932303e60b0). Readback da branch confirmou commit e oito arquivos; [CI 49829472349](undefined): in_progress, sem conclusão. Sem teste em aparelho. A documentação central é proposta separada, sem importar código Android à main.

## Adendo — rotação Android
- [x] CI e build debug da correção de ditado aprovados (49829472349); aparelho pendente.
- [ ] Rotação local/remota com prévia, desfazer e confirmação implementada em staging; validar CI e aparelho, incluindo CORS bloqueado e foto original mantida. Depois caminho Drive.

- Commit funcional: [fd69eb7](https://github.com/WelissonS/meu-inventario/commit/fd69eb771e77844beb7b3c48de0775d71eae5e5e). CI 49831487758: in_progress, sem conclusão. Sem publicação ou teste físico.

## Adendo — teste de rotação
- [ ] CI 49831487758 não concluída com êxito: 60/60 testes Node, mas timeout do teste CORS e build pulado. Harness HTTPS real local em nova revisão; aguardar evidência de CI e aparelho antes de marcar concluído.

- Commit de correção do teste: [4c7a9bd](https://github.com/WelissonS/meu-inventario/commit/4c7a9bd15d23ce2d13483c9666035197b0b6c963). CI 49831948291: in_progress, sem conclusão. Sem publicação.

## Adendo — Google Drive
- [x] Teste Chromium de rotação real aprovado em 49831948291.
- [ ] Caminho parcial/confirmado com escopo existente implementado em staging; conferir fixture Java, build e dispositivo. Não requer autorização mais ampla nem altera dados.

- Commit funcional: [18f5f67](https://github.com/WelissonS/meu-inventario/commit/18f5f6759f323c07dfe67dbcc7632016d12a92d8). CI 49832543315: in_progress, sem conclusão. A CI de rotação 49831948291 foi confirmada integralmente com sucesso. Sem publicação.

## Adendo — ficha de produto
- [ ] Ações diretas e informações de lote/código de barras implementadas em staging; validar CI e aparelho. Próximo: notificações.

- Commit funcional: [907e25a](https://github.com/WelissonS/meu-inventario/commit/907e25af5ccd9495b20d631bdbfd0d61ad412430). CI 49833115457: in_progress, sem conclusão. Sem publicação.

## Adendo — notificações Android
- [x] Ficha de produto compilada e testada em CI 49833115457; teste em aparelho pendente.
- [ ] Recuperação de agendamento persistido, estado verificável, ícone e atalho de som/permissões implementados em staging; validar CI, reinício e entrega real. Próximo: IA e sincronização.

- Commit funcional: [5a62dc1](https://github.com/WelissonS/meu-inventario/commit/5a62dc15fcfdd5f7f8ccd5b207c96a4e92112465). CI 49834607960: in_progress, sem conclusão. Sem publicação.

## Adendo — assistente Android
- [x] CI de notificações 49834607960 aprovada; aparelho pendente.
- [ ] Transferência nativa de rascunho e importação revisada implementadas, CI/aparelho pendentes.
- [ ] Contrato direto nativo entre autenticação e gateway, autorização de publicação, limites existentes e testes simulados/real autorizado; não confundir rascunho com chat direto.

- Confirmação após interrupção: commit e9ea31751b5361d3125bfb6e9554222f2c445850 em dev/v08-native-navigation; [CI 49852120400](https://github.com/WelissonS/meu-inventario/actions/runs/49852120400) concluída com sucesso. Testes físicos e distribuição continuam pendentes. Nenhum deploy ou geração de IA efetuado.

## Consolidação Android — 16/12/2026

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

- Referência consolidada: commit 4fa460489a3c9d4fc8505d0661b453c47510954b em dev/v08-native-assistant-config. CI servidores anterior 49872292251 aprovada; CI integrada APK 49872956786 e servidores 49872956819 iniciadas, resultados finais ainda não confirmados. A entrada privada, a nova origem auth e o cliente HTTPS isolado aguardam validação real; gate false/flags 0. Nenhum deploy ou consumo real. A documentação consolida o histórico, não autoriza publicação.

## Consolidação — validação final local do assistente Android

## 16/12/2026 — pré-validação runtime e candidato
- CI servidores 49872956819 aprovada; APK 49872956786 Node/Chromium/build aprovados, JUnit/assinatura em execução na consulta. Candidato real montado em memória via GET do código ativo, SHA-256 f5e1ec5a80f12f1cef3eed8608b4ba38518ef4df43951ff1e4f17bf995ef02cb (1.375.739 bytes), fetch público inalterado, export privado presente; não salvo ou implantado. Adicionado teste local workerd/Miniflare com bundles reais, RPC nomeado, D1 fictício e provedor/limiter simulados; bloqueio de rede externa, teste de Access, sessão revogada e quota/registro. Branch separada dev/v08-native-assistant-runtime para preservar CI APK. ASSISTANT-DEPLOY-GATE.md registra critérios e sequência após autorização. Nova CI runtime pendente; nenhuma ativação.

## 16/12/2026 — correção da validação runtime
- CI Android 49872956786 e servidores 49872956819 concluídas com sucesso (APK, JUnit HTTPS loopback e assinatura incluídos). Primeira CI workerd 49873607526 compilou os bundles, mas falhou antes das requisições: D1 exec rejeitou linha de comentário do schema.sql. Corrigido setup local para executar somente quatro CREATE existentes individualmente, sem mudar schema de produção; acrescentado teste de esgotamento real do contador técnico D1 e ausência de nova reserva de IA. Nova CI pendente. Não houve deploy, ativação ou geração real.

- CI runtime [49874452174](https://github.com/WelissonS/meu-inventario/actions/runs/49874452174) aprovada integralmente após correção fcbb090: comunicação entre Workers no workerd local com binding RPC nomeado, D1 local, contador técnico esgotado, sessão revogada e Access simulado intacto; provedor e limitador de borda simulados. CI [49872956786](https://github.com/WelissonS/meu-inventario/actions/runs/49872956786) APK/JUnit HTTPS/assinatura e [49872956819](https://github.com/WelissonS/meu-inventario/actions/runs/49872956819) servidores aprovadas. Consulta GET de deployments/settings confirma versões ativas anteriores inalteradas e ausência do binding de geração nativa/flags novas. Candidato gateway montado em memória na etapa anterior, hash revisado; não implantado. Nenhum dado real, chamada OpenRouter ou publicação. Autorização específica necessária para implantar nos dois Workers existentes com flags 0, preservar bindings, Access, agendamentos, segredos e capacidade de reversão; validação real dos bindings e regressão pós-deploy são pendências. Ativação, primeira conversa e publicação APK exigem autorização separada. Próximo passo: obter autorização para implantação desativada; não repetir auditorias sem motivo.

## 16/12/2026 — implantação autorizada com IA direta desativada
- Implantação desativada autorizada expressamente pelo proprietário. CI handoff [49874997403](https://github.com/WelissonS/meu-inventario/actions/runs/49874997403) aprovada (build e RPC local), commit 8d8613a06fdfa8a6255a1aa5a33b8f65665925a3. Módulos públicos reconstruídos e SHA-256 verificado: auth 410d75b7ec0ab4db6a14e90af542ac1bdf8d79e2abcee1d58ae0af9f8d134e3c, gateway-module 3014133fe8c742922bd6a46acb3de0ccf17160622913d79f6afcd8dff766f863; candidato gateway f5e1ec5a80f12f1cef3eed8608b4ba38518ef4df43951ff1e4f17bf995ef02cb. Upload de versões Cloudflare com herança estrita, conferência das versões antes de direcionar tráfego, gateway primeiro e auth depois. Gateway ativo 4731b284-26be-4509-bfe5-c080de494b27 (deploy d2144f56-5d2b-42c2-8c2f-0c582c1ab619); auth ativo 318764c3-f2d9-4e6a-9dea-fab4e19ec0d8 (deploy fb26f4c9-da05-4ab4-8b88-e40756cfc877). Readback confirma 100% em cada nova versão, 19/9 vínculos antigos integralmente preservados, runtime e handlers preservados, flags V08_NATIVE_ASSISTANT_ENABLED=0 em ambos, serviço privado V08_NATIVE_ASSISTANT_GATEWAY para NativeAssistantGeneration confirmado na configuração auth. Versões anteriores acessíveis para reversão: gateway f0e99149-50a1-4eb5-8e0f-3bf7837e6155 e auth 25259f42-30b1-47ba-8477-562b7b053489. Nenhuma regra Access, cron, segredo, banco, inventário, contratação ou distribuição APK alterada; nenhuma geração OpenRouter solicitada. Primeiro preflight auth parou por hash do envelope multipart variável, sem upload; confirmado hash estável do módulo e versão anterior intacta antes de prosseguir. Tentativa GET externa às rotas pelo navegador da conversa não acessível; confirmação de configuração não substitui smoke HTTP ou RPC real. Próximo: validar acesso HTTP desativado e regressão de login/rotas web sem geração, usando ferramenta autorizada ou aparelho do proprietário; somente depois solicitar autorização separada para ativar flags e primeira conversa gratuita. APK gate false e publicação não autorizada. Não repetir implantação já confirmada.

## 16/12/2026 — validação HTTP pós-implantação e preparação da ativação
- Validação pós-implantação concluída com 6 testes HTTP reais sem credenciais, sem redirecionamento seguido e sem geração. Branch dev/v08-native-assistant-smoke, commit 42d32adb67d8525be6e188acb2c0c03e67cea4b2; CI [49876131785](https://github.com/WelissonS/meu-inventario/actions/runs/49876131785) sucesso, job 153699119725: assistente GET/POST HTTP 503 assistant_unavailable, providerCallBlocked=true, automaticRetry=false, paidFallback=false, inventoryWritesEnabled=false, JSON no-store e sem CORS; auth Origin indevido HTTP 400 e status sem sessão HTTP 401; assistente web e gateway nativo HTTP 302 para Cloudflare Access (HTTPS, sem seguir redirecionamento). A consulta auth sem sessão utiliza uma tentativa do contador técnico de autenticação; nenhum dado de inventário escrito. Readback Cloudflare: gateway 4731b284-26be-4509-bfe5-c080de494b27 e auth 318764c3-f2d9-4e6a-9dea-fab4e19ec0d8 a 100%, flags V08_NATIVE_ASSISTANT_ENABLED=0, binding privado confirmado. Nenhum deploy adicional, ativação, crédito de IA ou publicação APK. Login positivo do proprietário, RPC em produção com sessão válida e geração real ainda não exercitados. Preparação de ativação: manter ambos desligados até autorização explícita; verificar primeiro login do proprietário em dispositivo autorizado e disponibilidade/quota do modelo gratuito já configurado, sem fallback pago; se autorizado, ativar gateway primeiro mantendo ingress auth fechado, conferir flag e bindings; ativar auth somente após revisão, testar status autenticado sem geração, então uma única mensagem fictícia com consentimento e verificar registro/quota/custo reportado; se houver divergência, desativar ingress auth imediatamente e gateway, usar versões desativadas para reversão. APK gate false no código validado; preparar build privado de teste com gate habilitado somente sob autorização separada e sem publicar a distribuição oficial. Não repetir implantação ou smoke já aprovados salvo mudança de versão/necessidade. Próxima ação: validar login positivo e solicitar autorização de ativação controlada e teste gratuito, sem publicar APK; preservar inventário, Access, limitadores e segredos.

## 16/12/2026 — ativação controlada fase 1, ingresso bloqueado
- Ativação controlada autorizada explicitamente pelo proprietário, sem publicação APK. Pré-validação Cloudflare confirmou versões desativadas anteriores, hashes exatos dos três módulos, OpenRouter habilitado previamente, guardas de quota verificada/preço zero/sem fallback e auth owner mode. Consulta SQL exclusivamente SELECT COUNT ao D1 técnico de autenticação confirmou 0 sessões não expiradas; nenhum token/identificador retornado e nenhuma alteração ao D1. Ativação fase 1: gateway privado versão 8af3fe31-d894-4264-bedd-51c0c5e9f501, deploy 8e724144-23a8-42fc-8427-c0aa62b5aa7a, 100% de tráfego; módulos idênticos aos já aprovados, herança estrita de 19 bindings, única mudança V08_NATIVE_ASSISTANT_ENABLED=1, runtime e handlers preservados. Auth permanece versão 318764c3-f2d9-4e6a-9dea-fab4e19ec0d8 a 100%, V08_NATIVE_ASSISTANT_ENABLED=0, binding privado correto. Readback confirmou ambos. Entrada Android segue fechada; APK gate false. Reversão gateway disponível à versão desativada 4731b284-26be-4509-bfe5-c080de494b27. Nenhuma geração ou consulta à quota externa solicitada, nenhum custo de IA observado nesta etapa, nenhum inventário ou regra Access alterado. Disponibilidade efetiva do modelo e quota da conta ainda não confirmadas; não declarar conversa pronta. Próximo: proprietário autenticar-se no aplicativo instalado, sem compartilhar token; conferir contagem agregada de sessão válida, preparar/verificar disponibilidade gratuita com os limitadores existentes; só então ativar ingress auth, validar sessão/status e preparar primeira mensagem fictícia consentida. Autorização de ativação já concedida; publicação APK continua proibida. Se aplicativo instalado não oferecer login, preparar um caminho privado de teste sem publicação, sem contornar autenticação. Não repetir ativação gateway.

## 16/12/2026 — sessão do proprietário confirmada e ativação fase 2
- Proprietário apresentou captura do aplicativo instalado com sessão Google conectada, verificada pelo servidor, autorização Drive confirmada, pasta vinculada e subpastas prontas (caminho parcial). Consulta agregada SELECT COUNT ao banco técnico confirmou 1 sessão ativa em modo owner; nenhum token/identificador retornado. Catálogo público OpenRouter confirma NVIDIA Nemotron 3.5 Super VL (free), nvidia/nemotron-3.5-super-vl:free, preço zero (consulta 16/12/2026). Quota efetiva da conta ainda não confirmada, continua obrigatoriamente verificada pelo núcleo antes de cada geração; sem fallback pago. Ativação fase 2 conforme autorização anterior: auth versão 33406afa-4ba3-4c77-b2da-561fc7f61f1e, deploy c48838d8-615f-46a0-96f0-193f6fa20f34, módulo SHA-256 original conferido, herança estrita de 10 vínculos, única mudança V08_NATIVE_ASSISTANT_ENABLED=1, runtime/handlers e vínculo privado preservados. Readback confirma gateway 8af3fe31-d894-4264-bedd-51c0c5e9f501 e auth 33406afa-4ba3-4c77-b2da-561fc7f61f1e a 100%, flags 1, binding privado correto, 20/11 vínculos. Primeiro script de consulta falhou por sintaxe, sem alterações; consulta corrigida confirmou sessão. Reversão auth desativado 318764c3-f2d9-4e6a-9dea-fab4e19ec0d8, gateway desativado 4731b284-26be-4509-bfe5-c080de494b27. Nenhuma geração, teste RPC positivo real ou consulta de quota externa executada; nenhum APK publicado. Próximo: preparar versão privada de teste do Android com integração ativada, sem distribuição oficial, somente mediante autorização; testar status autenticado no dispositivo e uma única mensagem fictícia gratuita, com consentimento e confirmação de quota/custo reportado, mantendo bloqueio quando quota não verificável. Não repetir login ou ativação se sessão ainda válida; não solicitar token.

## 16/12/2026 — APK privado autorizado e preparação do build 0.8.104
- Proprietário autorizou preparar a versão privada do Android com assistente integrado, sem publicação oficial. Confirmado repositório de distribuição privado e latest personal-1103 (0.8.103). Base do novo build é descendente direto da versão distribuída, 26 commits à frente, sem alterações nos arquivos de persistência/sincronização de dados. Branch dev/v08-native-assistant-private-test, commit 473abbbda7e4198da02bc35cfe2b54c6cbd20acf. Gate padrão da fonte permanece false; cópia Java gerada somente nessa branch com env explícito tem gate true. Versão privada reservada 0.8.104/1104; próximas versões precisam de versionCode maior, não reutilizar 1104. Workflow exige testes de protocolos/Chromium/JUnit, pacote br.com.meuinventario.dev, versão 1104 e assinatura estável já configurada; só depois guarda APK e SHA256SUMS em rascunho private-assistant-test-1104 do repositório privado, sem manifesto de atualização e sem alterar latest; não usa artefato público. Estado CI: [{"id":49878296331,"status":"in_progress","conclusion":null}]. APK pronto e rascunho ainda não confirmados; nenhuma instalação, publicação oficial, alteração de inventário ou geração. Próximo: conferir CI, rascunho/asset/hash e latest; após aprovação orientar backup verificável e instalação como atualização, nunca desinstalar/limpar dados, parar se assinatura ou pacote incompatíveis. Validar sessão/status e primeira mensagem fictícia consentida exclusivamente gratuita, respeitando a verificação de quota; não solicitar credenciais.

## 16/12/2026 — APK privado 0.8.104 aprovado e disponível
- Build privado 0.8.104/1104 concluído. CI anterior 49878296331 falhou na resolução Maven; corrigido por bda0e7325bc8f917628c1bb58e1f70edae6f3cfe com uma nova tentativa limitada e refresh-dependencies, sem modificar app/dependências. CI [49879289632](https://github.com/WelissonS/meu-inventario/actions/runs/49879289632) sucesso integral: protocolos, Chromium, APK, JUnit HTTPS, assinatura estável, pacote br.com.meuinventario.dev e versionCode 1104. Repositório de distribuição confirmado privado; rascunho 485312078, tag private-assistant-test-1104, draft=true, contém apenas APK meu-inventario-1104-assistente-teste.apk (6.862.329 bytes, SHA-256 3b1b9c64b38bd4202ce311ee99f69fdbe965c8c57581f56322e11be728f8622f confirmado pelo metadado do asset GitHub) e SHA256SUMS.txt. Latest continua personal-1103, sem publicação oficial nem manifesto novo. Não instalado nem testado em dispositivo. Próximo: proprietário realizar e conferir backup existente, instalar APK privado como atualização sem desinstalar ou limpar dados, verificar inventário, sessão Google/Drive e status do assistente; primeira conversa fictícia única e consentida exclusivamente gratuita após verificação de quota. Parar se Android pedir desinstalação ou se backup não estiver confirmado. Não repetir build ou publicar rascunho; versionCode futuros maiores que 1104.

## 16/12/2026 — teste físico iniciado, linha de base do consumo
- Proprietário confirmou instalação 0.8.104. Readback Cloudflare confirma gateway 8af3fe31-d894-4264-bedd-51c0c5e9f501 e auth 33406afa-4ba3-4c77-b2da-561fc7f61f1e a 100%, flags 1, owner mode e binding privado corretos, 1 sessão não expirada. Contagem agregada SELECT somente leitura de openrouter_usage_attempts scope live nas 24h até 2026-12-16T19:16:40.238Z: zero registros. Primeira consulta usou nome de coluna incorreto, falhou sem alteração; schema consultado e started_ms confirmado. Contador local não confirma saldo/quota/billing externo. Nenhuma geração solicitada nesta execução. Próximo: proprietário conferir inventário e Drive após instalação, abrir Assistente, iniciar nova conversa, escolher envio OpenRouter gratuito se disponível, enviar uma única mensagem fictícia e confirmar diálogo nativo (não incluir dados pessoais/inventário). Se falhar, não repetir; reportar resposta/erro sem credenciais. Depois consultar registro agregado e status de tentativa, sem inferir cobrança a partir de contador local; teste positivo RPC e quota efetiva pendentes. Não publicar rascunho ou alterar servidores.

## 16/12/2026 — primeira conversa real via web e diagnóstico do APK
- Teste físico: proprietário apresentou capturas da 0.8.104, modo IA protegida e redirecionamento ao navegador protegido, confirmação explícita da rota gratuita e resposta OpenRouter à mensagem fictícia 'Olá, tudo bem?'. Readback 2026-12-16T23:23Z: gateway 8af3fe31-d894-4264-bedd-51c0c5e9f501 e auth 33406afa-4ba3-4c77-b2da-561fc7f61f1e ativos, flags 1; 1 sessão ativa. SELECT agregado scope live últimas 24h: 1 tentativa state=response HTTP 200, 96 tokens entrada + 143 saída = 239. Primeira geração web confirmada, sem repetição registrada; cobrança efetiva não verificável por esse contador. Não houve geração direta Android comprovada. Antes, sessão expirada e zero tentativas. Inspeção código confirma chatDirectReady07 inicial false, seleção de IA protegida não conecta automaticamente, botão Conectar IA no aplicativo no menu de anexos + dispara apenas status autenticado, sem geração; caminho antigo copia e abre navegador quando não conectado. Próximo: voltar ao APK, manter IA protegida, abrir + e tocar Conectar IA no aplicativo; confirmar status sem enviar, então realizar uma única mensagem de teste nativa com consentimento. Se botão ausente ou status falhar, investigar bridge/status/session. Planejar correção UX: checagem automática de status sem geração, explicitar sessão expirada, não abrir navegador/cópia implicitamente, manter confirmação de envio e bloqueios. Nenhuma alteração ao app/servidor nesta etapa.

## 16/12/2026 — primeira conversa nativa aprovada no Android
- Primeiro teste nativo real da versão privada 0.8.104 aprovado: capturas do proprietário mostram diálogo Android 'Confirmar envio à IA', mensagem fictícia 'Olá, tudo bem?' e resposta OpenRouter na própria tela do APK, sem navegador ou importação. Readback Cloudflare às 23:25:35Z: gateway 8af3fe31-d894-4264-bedd-51c0c5e9f501 e auth 33406afa-4ba3-4c77-b2da-561fc7f61f1e ativos a 100%, flags 1, uma sessão ativa. Contador live 24h: duas tentativas state=response HTTP 200, 192 entrada, 319 saída, 511 total. Diferença contra leitura 23:23:23Z (uma tentativa, 96 entrada, 143 saída, 239 total): uma tentativa adicional, 96 entrada +176 saída =272 tokens. Evidência combinada confirma fluxo nativo positivo e nenhuma repetição registrada para o teste. Contador não comprova cobrança efetiva da conta; não afirmar custo real auditado. Nenhuma alteração de servidor, inventário ou publicação. Próxima prioridade sugerida: melhorar conexão automática de status (sem geração), feedback de sessão expirada e tornar alternativa externa explícita, mantendo confirmação nativa e limites. Depois testar contexto curto com dados fictícios, consultas locais sem geração, cancelamento e comportamento de limite com fixtures, sem esgotar quota real. Manter rascunho privado e distribuição oficial 0.8.103; novo APK privado só com autorização. Não repetir teste básico aprovado.

## 16/12/2026 — conexão automática do assistente em desenvolvimento
- Proprietário autorizou desenvolvimento de conexão automática preservando limitadores. Branch dev/v08-native-assistant-autoconnect, commit 1d4753b95c038676029691fde44881edd0bcacd3, CI [49933494207](https://github.com/WelissonS/meu-inventario/actions/runs/49933494207) iniciada, pendente de confirmação. APK-only overlay: status ao entrar na tela/selecionar modo não local, compartilhamento de consulta em andamento, intervalo 30s automático/5s manual, sem polling, sem geração. Antes do envio, status revalidado quando necessário, descartando continuação assíncrona se modo, tela ou rascunho mudou. Mantém rascunho em falha pré-envio/sessão expirada, estado de limite ou indisponibilidade explícito, alternativa externa apenas por ação explícita. Código Java de confirmação/transportes, gateway, quota, armazenamento, versão distribuída e APK instalado não alterados. Testes VM e inspeção de wiring adicionados, CI staging inclui protocolos, Chromium, APK/JUnit sem assinatura privada, publicação ou instalação. Primeira tentativa de criação excedeu limite de chamadas do conector, branch ausente verificada e segunda execução criou commit. Próximo: confirmar CI, corrigir regressões, então preparar próxima versão privada com autorização, conferir status automático e expiração no aparelho. Não repetir conversas aprovadas ou alterar servidores.

## 16/12/2026 — validação aprovada e compilação privada 0.8.105
- CI de staging 49933494207 concluída com sucesso integral, inclusive APK debug, testes JUnit de transporte e Chromium. Proprietário autorizou preparação da próxima versão privada; branch dev/v08-native-assistant-private-105, commit 8f8c354d286c99bc8479e8de9c953323fa3d7857, execução [49933945467](https://github.com/WelissonS/meu-inventario/actions/runs/49933945467) em andamento. Versão 0.8.105/1105 reservada, superior à 0.8.104 instalada. Gate true exclusivo para cópia Java gerada nessa branch; fonte padrão false. Workflow repete testes e exige assinatura estável e pacote, guarda apenas APK e hash em rascunho private-assistant-test-1105 privado, sem manifesto, sem publicação/alteração do latest personal-1103; rascunho anterior 1104 preservado. Nenhuma alteração de armazenamento, servidor, quota ou geração. Próximo: conferir CI privada, assinatura, hash e rascunho; backup verificado, instalar como atualização sem desinstalar; testar conexão automática sem geração e posteriormente consentimento/cancelamento/expiração/contexto. Não repetir build se aprovado.

## 16/12/2026 — APK privado 0.8.105 aprovado e disponível
- Build privado 0.8.105/1105 concluído integralmente, CI [49933945467](https://github.com/WelissonS/meu-inventario/actions/runs/49933945467), commit 8f8c354d286c99bc8479e8de9c953323fa3d7857: testes de conexão automática, protocolos, Chromium, APK, JUnit, assinatura estável, pacote br.com.meuinventario.dev e versão aprovados. Repositório distribuição privado confirmado; rascunho 485614340 private-assistant-test-1105 draft=true, somente APK meu-inventario-1105-assistente-teste.apk (6.866.425 bytes, SHA-256 9b9d6ba85672ab83d1cccc9efe85ea41dabc678175a89a4ed1e3bbf611ddf0fc, metadado GitHub) e SHA256SUMS.txt; latest personal-1103 intacto. Rascunho 1104 preservado. Nenhuma publicação oficial, geração de IA, alteração de servidor ou inventário. Disponível para instalar como atualização sobre 0.8.104 após backup conferido, sem desinstalação/limpeza de dados. Próximo: proprietário confirma instalação; testar conexão automática sem geração ao abrir Assistente, verificar sessão e contagem antes/depois, depois consentimento/cancelamento/expiração/contexto com testes proporcionais. Teste físico da nova versão pendente; não repetir compilação aprovada.

## 16/12/2026 — conexão automática validada visualmente na 0.8.105
- Proprietário confirmou instalação 0.8.105. Captura da tela do Assistente às 19:13 locais mostra modo Automático e indicação 'IA conectada · envio mediante confirmação', sem mensagem digitada; conexão automática positiva confirmada visualmente. Baseline 16/12 23:55:47Z: duas tentativas, 511 tokens, sessão ativa; leitura 17/12 00:14:06Z: uma nova reserva, ainda sem tokens; readback 00:14:40Z: nova tentativa iniciada 00:14:02.608Z, state=response, HTTP 200, 394 tokens; total 3 tentativas/905 tokens. Não é possível atribuir a nova chamada ao simples abrir da tela: rota GET no core retorna status antes de reservar/chamar provedor, mas duas novas capturas do proprietário não ficaram acessíveis para inspeção nesta execução. Confirmar se houve envio consentido nessa terceira chamada, sem inferir seu conteúdo. Teste isolado de consumo zero na abertura ainda não conclusivo por ausência de leitura intermediária antes do envio. Servidores/flags ativos e sessão válida; nenhuma alteração de infra, inventário ou chamadas de geração pelo agente. Próximo: esclarecer se foi enviada mensagem e repetir somente entrada sem envio se necessário, depois validar cancelamento sem consumo, consulta local, expiração e contexto fictício. Não recompilar nem publicar.

## 16/12/2026 — renovação segura da sessão do assistente
- Na 0.8.105, proprietário relatou sessão expirada e envio bloqueado. Readback Cloudflare 17/12 00:21Z: zero sessões ativas, três respostas HTTP 200 e 905 tokens inalterados; bloqueio sem nova geração registrado. Proprietário autorizou renovar sessão automaticamente com segurança. Branch dev/v08-assistant-session-renewal, commit 9a46e0c62b1ef3b41462ded73f8b497bbed9232a, CI [49941440453](https://github.com/WelissonS/meu-inventario/actions/runs/49941440453) iniciado. Implementação Android: vencimento local torna token inutilizável, recorde anterior cifrado em Keystore/noBackup mantém identificação por janela máxima de 24h após expiração (sem alterar validade da sessão no servidor); nova autenticação com nonce novo, Credential Manager filtrando contas anteriormente autorizadas, auto-select quando disponível, identidade anterior confrontada e verificada pelo servidor. Uma tentativa automática por vencimento por processo, com tempo máximo, sem repetição de geração; rejeição de sessão remota e logout limpam registro, não reautenticam silenciosamente. Reconectar com Google direto no Assistente, ação explícita e restrita a sessão/status, mantém rascunho. Google pode exigir confirmação de identidade; quem perdeu registro antigo precisa reconectar uma vez. Nenhuma alteração nos limitadores, endpoints, validade das sessões, transporte de geração, armazenamento do inventário ou Drive; consentimento de envio e rota gratuita preservados. Testes estáticos/VM e JUnit da janela de renovação adicionados, CI de staging sem publicar nem assinar para distribuição. Próximo: confirmar CI e corrigir falhas; depois preparar versão privada superior a 1105 somente com autorização, validar no aparelho renovação real, conta errada, logout, cancelamento e contador. 0.8.105 instalada ainda não contém melhoria.


## 16/12/2026 — versão privada 0.8.106
- [x] Preparar versão privada 0.8.106 com renovação segura (CI de staging aprovada, commit 3ff18cb8656e834db336afd4f3877c87ab2d6350).
- [ ] Confirmar [CI privada](https://github.com/WelissonS/meu-inventario/actions/runs/49942680668), assinatura estável, SHA-256, pacote/versão, rascunho 1106 e manutenção de latest personal-1103.
- [ ] Aceite físico da sessão renovada, rascunho, cancelamento, identidade, logout e não repetição de geração; preservar autenticação, dados e limitadores.


## 26/12/2026 — proteção de reconexão do assistente
- [x] CI/assinatura e distribuição privada 0.8.106 aprovadas; instalação e testes físicos básicos relatados. [ ] Confirmar CI da proteção de reconexão 13629f5301ead499518dcc4ec06925eaa8b6c0bf e teste físico em nova versão privada autorizada. [ ] Validar expiração real e identidade/logout/cancelamento/ausência de geração automática; sincronização, backups e migração seguem pendentes.


## 26/12/2026 — preparação privada 0.8.107
- [x] CI staging de reconexão 52054496336 aprovada. [ ] Confirmar CI privada 0.8.107/1107 (39fc5752a7d8c0490ca51be7d9f4dff703b92f52), assinatura estável, hash, pacote e rascunho sem manifesto. [ ] Testar reconexão, texto preservado, consulta local, expiração e consentimento no aparelho.


## 27/12/2026 — APK privado 0.8.107 aprovado
- [x] CI privada 0.8.107/1107, assinatura estável, pacote/versão, hash registrado e rascunho privado confirmado; latest preservado.
- [ ] Instalação e validação física da reconexão, renovação pós-expiração, rascunho e cancelamento, sem consumo artificial.


## 29/12/2026 — IA dedicada ao cadastro e quatro abas
- [x] 14 testes físicos 0.8.107 relatados; [ ] CI e teste físico da barra de quatro abas e seção IA. [ ] Gerenciamento de chaves pessoais com cofre cifrado, autenticação Google persistente/renovável, recuperação multiaparelho, isolamento, revogação e sem exposição em backups. [ ] Integração efetiva de IA para interpretação de texto e pesquisa de cadastro, estrutura validada, fontes, confirmação humana e fallback local, cotas gratuitas existentes. [ ] Sincronização e backup/restore fictícios. Chat genérico deixa de ser prioridade, histórico preservado.
