# Status implementado — 16/12/2026

Levantamento inicial. Evidências: código e commits do GitHub, logs de Actions e relatos de aceitação do proprietário (estes últimos não equivalem a verificação independente). O estado de uma implantação deve ser consultado novamente. Nenhuma alteração funcional nesta auditoria.

## Site/PWA
- main no início da auditoria: a6c29d03e28fd60a83adcdff04d0358d51a5134e; index.html blob d5aa97993756a3161c7b9d09c9889d20c8101308; VER06=0.7.5. Endereço: https://welissons.github.io/meu-inventario/. Entrega da última atualização pelo Pages e uso em aparelho ainda não confirmados.
- Inventário local (meu-inventario-v01, schemaVersion 1): produtos/unidades com productId/id, lotes, quantidades, validade, consumo, histórico, notas, locais, categorias, favoritos, compras, reposição, alertas e filtros. Interface responsiva, temas, layouts, navegação e pesquisa. Preservar todos os campos desconhecidos. Backup JSON/ZIP, prévia, proteção de abertura/gravação e recuperação. Não implica migração real ao APK.
- Cadastro manual, pesquisa por texto/voz, código de barras, foto/OCR, várias fotos e leitor de página por link; integrações variam conforme navegador e catálogo. Atualização pela internet, edição manual, ficha e agrupamento. Referências: commits 312f226, b120b9a, f8e556e.
- Assistente 0.7.1–0.7.5: consultas locais, histórico opcional, contexto revisável, importação de resposta, integração autenticada e fallback de copiar/colar. Sessão direta entre origens apresentou falha em aparelho; não afirmar resolvida.
- Atualizar por link (a7dfaec): comparação e seleção individual de nome, marca, apresentação, código de barras, descrição e foto; lista permitida de campos, não recria produto/unidades, não apaga valores por ausência no link. Funções editLinkReview07/editLinkPatch07.
- Galeria (a6c29d0): HTML/JSON-LD, VTEX e fallback do leitor de texto; até 40 URLs HTTPS únicas, filtragem, recomendação de fundo branco por pixels das bordas, todas as opções recuperadas permanecem visíveis; escolha manual e manter foto atual. Somente capa escolhida entra no fluxo de gravação. Sem novo provedor de IA. Limitações: CORS, galerias dinâmicas/bloqueios, heurística não reconhece texto publicitário com certeza, não garante todas as fotos/variantes. Teste com loja real e PWA instalada pendente.
- [Teste da galeria](https://github.com/WelissonS/meu-inventario/actions/runs/49801268942): sucesso, Chromium, fixtures fictícias; extração HTML/VTEX, cadastro e edição, escolha manual, recomendação, manter capa, preservar quantidade/validade e filtrar URLs. Logs do job 153433753547 confirmados. Falhas anteriores do harness (incluindo ReferenceError: start is not defined) corrigidas. Não equivale a teste de rede real nem a gravação com dados pessoais.
- sw.js usa cache de código estático com rede primeiro e fallback offline; não limpar armazenamento para atualizar.

## APK Android 0.8 — separado do site
- Branch de distribuição experimental dev/v08-apk-drive-handoff, HEAD 66c975936a775bc8e2254e0a5b25bbfaa196a442. Capacitor, Android SDK 36, Java 21, HTML empacotado, package br.com.meuinventario.dev, armazenamento de teste isolado, importação oficial bloqueada por projeto.
- Versão 0.8.103 confirmada pelo log do [build](https://github.com/WelissonS/meu-inventario/actions/runs/49366175485): compilação, assinatura/verificação, manifesto e publicação no canal privado explicitamente habilitado concluídos naquela execução. Não confirma qual versão está instalada hoje. README mobile antigo descreve fase anterior; não tratá-lo como estado atual.
- Código nativo integra módulos de armazenamento SQLite, Google/Drive, atualizador, UI de ajustes, sincronização experimental, proteção de gravação e alertas. Release notes em v08/update/release-notes.json: navegação Voltar, rotação de fotos locais, fundo branco para novas imagens transparentes, colagem de links, assistente compacto, ditado em português, caminho Drive, sincronização após gravações, lembretes opcionais 7/30 dias, logos Cloudflare/OpenRouter/Gemini/Tavily. Notas descrevem implementação, não certificam funcionamento de todos os dispositivos.
- [Armazenamento](https://github.com/WelissonS/meu-inventario/actions/runs/49366175424) e [atualizador](https://github.com/WelissonS/meu-inventario/actions/runs/49366174997): sucesso no mesmo SHA, auditoria de mutações do HTML e testes de atualização.
- Staging dev/v08-safe-dialogs e dev/v08-native-navigation no mesmo HEAD d7428c055c4685b5af55af44327d29ca6881855d: correções de insets/diálogos, foco/moldura do atualizador e espaçamento das categorias sem alterar breakpoints. [CI de layout](https://github.com/WelissonS/meu-inventario/actions/runs/49410374424): 58 aprovados, 0 falhas; geometria Chromium e build Android staging, sem publicação/instalação. Não promover sem autorização.
- Relatos do proprietário: notificações de teste e logos de nuvem funcionaram; microfone/ditado ainda com problema, rotação de imagens remotas não resolvida, caminho Drive incompleto em certos casos. Não houve revalidação física nesta auditoria. Ver planejamento. Integração final da IA, migração e sincronização com inventário real não liberadas.

## Infraestrutura e decisões
- Arquitetura atual: offline-first no APK (SQLite/local), Google para identidade e Drive para dados, imagens, backups e sincronização; Cloudflare para gateway IA/quotas. PWA continua fonte do inventário existente até migração expressa. Não voltar ao plano de D1/R2 como banco pessoal principal.
- dev/cloud-readonly-07 HEAD cecdbc59da7eae3aa9a583b5f921bd59d7986cb4. Código/histórico de proteção, leitura, reservas, reconciliação, assistente privado e trial isolado. [Auditoria extensa anterior](https://github.com/WelissonS/meu-inventario/blob/cecdbc59da7eae3aa9a583b5f921bd59d7986cb4/tests/sync-cross-device-audit-2026-12-11.md), blob 0b32bdea3a02409ed278c51943f6f299d9c5345b, preservada.
- Gateway com Gemini, Groq, OpenRouter, Workers AI e Tavily em etapas diferentes; modelo gratuito, cotas/limitadores e autenticação protegida. Histórico do proprietário: OpenRouter chat/visão e pesquisa Tavily demonstrados em ambiente privado, Gemini não liberado para uso final naquela fase. Worker .155 era o último estado relatado em 13/12; estado ativo, faturas, cotas, segredos, Drive e banco não consultados ao vivo nesta auditoria. Não confundir código com serviço implantado. Sem autorização para ativação, gastos ou mudança de credenciais.
- D1/R2 e laboratórios anteriores: histórico preservado na auditoria; não apagar nem migrar automaticamente. Testes de restauração/concorrência foram fictícios, não prova de segurança da migração real.

## Limites da auditoria
Leitura direcionada de branches, commits recentes da main, README, index.html, scripts/notes APK e auditoria histórica; não revisão linha a linha de todo o repositório, nem teste físico ou auditoria financeira. Git é o histórico integral dos commits existentes; usar links do CONTINUIDADE para consultar alterações anteriores. Documentação é incremental e deve ser complementada com evidências futuras.

## Protocolo de continuidade
- Seis arquivos (incluindo README) conferidos em docs/continuidade, commit 734f660e35b21c1578dbbf27dcbd1a268f5fa931. Proprietário autorizou expressamente incorporar somente a documentação à main pelo PR #1 em 16/12/2026. Confirmar merge e readback antes de declarar integrado; nenhuma alteração funcional ou de infraestrutura faz parte da mudança.

- Integração confirmada: PR #1 mesclado em 6188eff94eb871743eca778d759cfb8704e81f7d. Readback dos seis arquivos na main e diff exclusivamente documental aprovados. index.html conserva blob d5aa97993756a3161c7b9d09c9889d20c8101308. Nenhum teste funcional novo necessário para este diff; implantação Pages não verificada.

## 16/12/2026 — retomada Android (staging)
- Proprietário priorizou o APK e adiou a validação/atualização do site. Branch dev/v08-native-navigation, base d7428c0, cinco commits à frente da distribuição 0.8.103.
- Correção candidata de ditado: substituir exigência transitória de foco da janela por estado RESUMED e atividade válida; conservar checagem de foco para clipboard. Distinguir ausência de serviço, bloqueio de segurança, cancelamento e fala vazia; preservar rascunho e não enviar automaticamente. Acrescentados testes de regressão em mi08-polish.test.mjs. Causa no aparelho ainda não confirmada. CI e teste físico pendentes na criação do commit. Nenhuma versão distribuída.

- Referência funcional: [57b69c5](https://github.com/WelissonS/meu-inventario/commit/57b69c5e734fb1fdd9def03db6547932303e60b0). Readback da branch confirmou commit e oito arquivos; [CI 49829472349](undefined): in_progress, sem conclusão. Sem teste em aparelho. A documentação central é proposta separada, sem importar código Android à main.

## 16/12/2026 — rotação de fotos Android
- Ditado: [CI 49829472349](https://github.com/WelissonS/meu-inventario/actions/runs/49829472349) concluído com sucesso (testes, Chromium e APK debug); aceitação física pendente.
- Rotação APK: imagens locais e HTTPS legíveis por CORS, sem proxy ou credenciais, JPEG em fundo branco e até 600px, limite de espera 12s; erro mantém foto original. Cadastro usa rascunho; ficha existente ganha prévia, desfazer e salvamento explícito, com verificação de identidade/fotos antes de aplicar. URLs bloqueadas exigem escolher a imagem pela galeria; não garante acesso a todas as lojas. Testes unitários e Chromium com origens fictícias acrescentados; CI do novo SHA e teste físico pendentes. Base 57b69c5, sem release.

- Commit funcional: [fd69eb7](https://github.com/WelissonS/meu-inventario/commit/fd69eb771e77844beb7b3c48de0775d71eae5e5e). CI 49831487758: in_progress, sem conclusão. Sem publicação ou teste físico.

## 16/12/2026 — correção de teste de rotação
- CI 49831487758: 60 testes Node aprovados, 0 falhas; geometria em cinco tamanhos, claro/escuro aprovada. Teste Chromium de CORS negado expirou na linha 133; build APK pulado. A hipótese é que a interceptação Playwright pode entregar resposta sem impor CORS real; não tratar como causa comprovada.
- Teste substituído por dois servidores HTTPS loopback em portas distintas, certificado temporário e PNG gerado pelo navegador; origem autorizada explicitamente, origem negada sem cabeçalho CORS; sem acesso a lojas externas. Verifica rotação real e preservação da origem em caso de bloqueio. Código funcional não alterado nesta correção de harness. Nova CI pendente. Não declarar a rotação validada antes do resultado; teste físico ainda pendente.

- Commit de correção do teste: [4c7a9bd](https://github.com/WelissonS/meu-inventario/commit/4c7a9bd15d23ce2d13483c9666035197b0b6c963). CI 49831948291: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — caminho Google Drive
- Rotação: CI 49831948291 confirmou testes Node e Chromium, incluindo CORS autorizado/negado real e cinco resoluções. Build debug e verificação de assinatura concluídos com sucesso. Teste físico pendente.
- Drive: separada a identificação da raiz da travessia de ancestrais acessíveis; sem inferir nomes, sem ampliar drive.file, sem alterar pastas. Caminho parcial explícito e ocultado sem sessão/conexão confirmada. Helper Java puro testado por fixture proposta (raiz negada, ciclo, ID incorreto, proprietário divergente, pasta excluída, limite, sessão revogada). CI do novo commit e teste físico pendentes; não houve acesso ao Drive real.

- Commit funcional: [18f5f67](https://github.com/WelissonS/meu-inventario/commit/18f5f6759f323c07dfe67dbcc7632016d12a92d8). CI 49832543315: in_progress, sem conclusão. A CI de rotação 49831948291 foi confirmada integralmente com sucesso. Sem publicação.

## 16/12/2026 — ficha de produto Android
- Drive: CI 49832543315 confirmou testes de layout/protocolos e Chromium; build debug e assinatura aprovados. Teste físico pendente.
- Ficha APK: ações diretas Adicionar unidades e Foto do produto em todos os produtos, inclusive sem estoque; código de barras quando informado, lote nas unidades, layout adaptável com alvos de toque de 48px. Mantidos os handlers existentes, edição, histórico, consumo e validações; sem mutação automática. Novos testes unitários e Chromium (cinco resoluções, claro/escuro) propostos; CI pendente.

- Commit funcional: [907e25a](https://github.com/WelissonS/meu-inventario/commit/907e25af5ccd9495b20d631bdbfd0d61ad412430). CI 49833115457: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — notificações Android
- Ficha: CI 49833115457 concluída com sucesso (testes Node, Chromium, build debug e assinatura). Aceitação física pendente.
- Notificações APK: verifica JobScheduler persistido e recupera agendamento ausente ao retornar ao app, sem ativar automaticamente nem pedir permissões; apresenta estado agendado/bloqueado/não confirmado. Atalho para configurações nativas de som/permissões, ícone monocromático próprio, preferência de canal Android preservada; registra dia após solicitação aceita e usa mesmo prazo na contagem/mensagem. Testes de contrato e build pendentes; teste real de reinício, som e entrega em aparelho indispensável.

- Commit funcional: [5a62dc1](https://github.com/WelissonS/meu-inventario/commit/5a62dc15fcfdd5f7f8ccd5b207c96a4e92112465). CI 49834607960: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — assistente Android
- Notificações: CI 49834607960 concluída com sucesso, incluindo build e assinatura debug; teste físico pendente.
- Assistente APK: constatado bloqueio intencional da origem https://localhost no contrato web app-status/app-chat; gateway exige origem do site e autenticação própria, distinta da sessão bearer do Worker de autenticação Android. Não ampliar CORS nem transportar token. Corrigido fluxo intermediário: cópia nativa explícita de rascunho até 600 caracteres, flag de sensibilidade Android, fallback somente web, uso também no contexto e importação com leitura nativa e revisão. Ocultar conexão direta incompatível e informar página protegida. Nenhuma geração automática, URL contendo conteúdo, uso pago ou deploy. CI e validação física pendentes. Conexão direta definitiva requer contrato autenticado entre serviços, autorização e testes isolados.

- Confirmação após interrupção: commit e9ea31751b5361d3125bfb6e9554222f2c445850 em dev/v08-native-navigation; [CI 49852120400](https://github.com/WelissonS/meu-inventario/actions/runs/49852120400) concluída com sucesso. Testes físicos e distribuição continuam pendentes. Nenhum deploy ou geração de IA efetuado.
