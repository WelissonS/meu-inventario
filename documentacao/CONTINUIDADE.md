# Continuidade — histórico cumulativo

Registro inicial em 16/12/2026. Não apagar entradas antigas; acrescentar adendos para corrigir fatos. Este resumo de marcos não substitui o histórico completo preservado no Git. Para reconstrução detalhada, consultar [commits main](https://github.com/WelissonS/meu-inventario/commits/main/), [branches](https://github.com/WelissonS/meu-inventario/branches), [Actions](https://github.com/WelissonS/meu-inventario/actions), [histórico Android](https://github.com/WelissonS/meu-inventario/commits/dev/v08-apk-drive-handoff/) e [histórico infraestrutura](https://github.com/WelissonS/meu-inventario/commits/dev/cloud-readonly-07/). Não copiar relatórios privados integrais ao repositório público.

## Histórico anterior — consolidação inicial
- Versões web 0.1–0.6: evolução de inventário local, consumo, lotes, categorias, interface, alertas, backups e pesquisa; consultar histórico main para datas/diffs originais. 0.6.7 layout compacto e Ajustes; 0.6.8 paleta e cards; 0.6.9 atualização internet e fotos; 0.6.10 OCR; 0.6.11 múltiplas fotos; 0.6.12 leitor de página; 0.6.13 edição/ficha/locais; 0.6.14 melhorias leitor/VTEX.
- 09–12/12: infraestrutura protegida, D1/R2 experimentais, limitadores, testes fictícios de sincronização, restauração e reservas. Histórico técnico extenso preservado sem alterações: [auditoria de 11/12 e adendos](https://github.com/WelissonS/meu-inventario/blob/cecdbc59da7eae3aa9a583b5f921bd59d7986cb4/tests/sync-cross-device-audit-2026-12-11.md). Não considerar os laboratórios como migração oficial.
- 0.7.0–0.7.5: proteção de gravação local, assistente e contexto, contagens consistentes, respostas revisadas e integração autenticada. Commits e9ea856, 0fb4152, 78b82cc, 09d4aa7, e1c0d78, e949883. Falha relatada de sessão direta no navegador; fallback preservado. Worker .155 relatado como ativo na fase anterior; revalidar antes de operar.
- 12–13/12: decisão de arquitetura offline-first APK/SQLite/Drive com Google para identidade e Cloudflare para IA. Site e inventário original permanecem independentes. Controle de franquias e proibição de novas despesas deliberadas sem autorização. Preparação de assinatura, conta, Drive, integração de interface MI08, ajustes e atualizador. O README mobile original é registro de fase inicial, não substitui estado posterior.
- 14/12: commits de layout 7c71d414, 99dbef07, 158c776b, 3a94b59a, 19899e6a; build de distribuição experimental 0.8.103, HEAD 66c9759, run 49366175485 (build/assinatura/manifesto/publicação privada aprovados), runs 49366175424 e 49366174997 aprovados. Staging d7428c0 com correções visuais, run 49410374424 (58 aprovados, zero falhas, build sem release). Relatos de dispositivo: notificações e logos de nuvem funcionaram; outras correções pendentes. Não presumir instalação da staging.
- 16/12: a7dfaec edição de produto via link com revisão e campos permitidos. da5dd63 galeria; d03f244 preservação da foto/URLs; 922d367 correções de acessibilidade e escolha manual; 0449177/e15d639/a6c29d0 ajustes de harness e teste integrado. Falha anterior de start indefinido registrada e corrigida; [run 49801268942](https://github.com/WelissonS/meu-inventario/actions/runs/49801268942) sucesso em Chromium fictício. Main avançou para a6c29d0; readback confirmou galeria. Pages e telefone real ainda não confirmados. Sem mudança de APK.

## 16/12/2026 — protocolo permanente de continuidade
- Motivo: permitir retomar em qualquer conversa/conta autorizada sem depender de memória. Criar AGENTS.md, quatro documentos e referências no README preservando o conteúdo anterior.
- Base web auditada: a6c29d03e28fd60a83adcdff04d0358d51a5134e. APK e staging auditados nos SHAs acima. Branches de referência adicionais: dev/site-edit-link, dev/site-link-gallery, dev/v08-device-feedback (66c9759), dev/v08-interface-polish, dev/v08-layout-integration, dev/v08-native-screen, dev/v08-native-ui-refinement, dev/v08-updater-compact, release/0.7.0. Nenhuma foi removida.
- Decisão: docs/continuidade separada da main para evitar publicação automática do Pages; integrar somente com autorização. Código, credenciais, dados, serviços e releases intocados. Referenciar documentação histórica em vez de duplicar material privado.
- Verificações: leitura dos HEADs, commits recentes, código relevante, README, release notes e logs de CI. Testes anteriores confirmados; nenhum novo teste físico, rede real ou cobrança. Conferir conteúdo/diff do commit de documentação e PR antes de encerrar.
- Próxima tarefa: verificar entrega web e aceitação da galeria, corrigir regressões, depois retomar APK staging. Ver PONTO-DE-CONTINUIDADE.md.

## Modelo para próximas entradas (acrescentar abaixo)
Data / objetivo / branch e SHA funcional / alterações / decisões e autorização / testes e resultados (com links) / limitações e pendências / próxima ação. Se uma entrada anterior estiver errada, acrescentar correção datada em vez de apagá-la.

## 16/12/2026 — autorização de integração da documentação
- Proprietário autorizou expressamente incorporar o protocolo à main. Revisão do PR #1 confirmou apenas seis arquivos Markdown, sem remoções ou alteração de código. A autorização é restrita à documentação, não a novos releases, despesas ou operações sobre dados. A próxima etapa funcional continua a mesma.

## 16/12/2026 — integração confirmada
- PR #1 mesclado na main em 6188eff94eb871743eca778d759cfb8704e81f7d. Readback dos seis arquivos aprovado e diff restrito a Markdown; index.html e sw.js preservados. Nenhuma nova publicação de APK, gasto deliberado, mudança de credencial ou operação sobre dados. Pages não verificado. Próxima ação: verificar entrega da galeria web conforme PONTO-DE-CONTINUIDADE.md.

## 16/12/2026 — retomada exclusiva do APK
- Ordem do proprietário: foco Android; site adiado. Staging dev/v08-native-navigation, pai d7428c055c4685b5af55af44327d29ca6881855d (cinco commits de correções sobre 0.8.103).
- Candidata de correção: ditado usa estado de atividade retomada em vez de foco transitório após confirmação; mensagens distintas para ausência de serviço, bloqueio e falhas; preserva rascunho e exige envio manual. Testes adicionados para consentimento, ocupado, cancelamento, erros, desconexão, limite e fallback. CI de staging sem publicação deve ser consultado; teste físico pendente. Não afirmar causa confirmada. Nenhuma modificação de site, dados, serviços ou distribuição.

- Referência funcional: [57b69c5](https://github.com/WelissonS/meu-inventario/commit/57b69c5e734fb1fdd9def03db6547932303e60b0). Readback da branch confirmou commit e oito arquivos; [CI 49829472349](undefined): in_progress, sem conclusão. Sem teste em aparelho. A documentação central é proposta separada, sem importar código Android à main.

## 16/12/2026 — rotação Android e confirmação do ditado
- Ditado: [CI 49829472349](https://github.com/WelissonS/meu-inventario/actions/runs/49829472349) concluído com sucesso (testes, Chromium e APK debug); aceitação física pendente.
- Base 57b69c5, dev/v08-native-navigation. Rotação APK: imagens locais e HTTPS legíveis por CORS, sem proxy ou credenciais, JPEG em fundo branco e até 600px, limite de espera 12s; erro mantém foto original. Cadastro usa rascunho; ficha existente ganha prévia, desfazer e salvamento explícito, com verificação de identidade/fotos antes de aplicar. URLs bloqueadas exigem escolher a imagem pela galeria; não garante acesso a todas as lojas. Testes de regressão e Chromium fictício adicionados; novo CI pendente. Sem publicação, alterações no site ou dados oficiais. Próximo: validar CI, caminho Drive.

- Commit funcional: [fd69eb7](https://github.com/WelissonS/meu-inventario/commit/fd69eb771e77844beb7b3c48de0775d71eae5e5e). CI 49831487758: in_progress, sem conclusão. Sem publicação ou teste físico.

## 16/12/2026 — correção de harness CORS
- Base fd69eb7, dev/v08-native-navigation. CI 49831487758: 60 testes Node aprovados, 0 falhas; geometria em cinco tamanhos, claro/escuro aprovada. Teste Chromium de CORS negado expirou na linha 133; build APK pulado. A hipótese é que a interceptação Playwright pode entregar resposta sem impor CORS real; não tratar como causa comprovada. Teste substituído por dois servidores HTTPS loopback em portas distintas, certificado temporário e PNG gerado pelo navegador; origem autorizada explicitamente, origem negada sem cabeçalho CORS; sem acesso a lojas externas. Verifica rotação real e preservação da origem em caso de bloqueio. Código funcional não alterado nesta correção de harness. Sem publicação ou alteração de inventário; caminho Drive permanece próxima tarefa após CI.

- Commit de correção do teste: [4c7a9bd](https://github.com/WelissonS/meu-inventario/commit/4c7a9bd15d23ce2d13483c9666035197b0b6c963). CI 49831948291: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — identificação do caminho Drive
- Base 4c7a9bd, dev/v08-native-navigation. Rotação: CI 49831948291 confirmou testes Node e Chromium, incluindo CORS autorizado/negado real e cinco resoluções. Build debug e verificação de assinatura concluídos com sucesso. Teste físico pendente. Drive: separada a identificação da raiz da travessia de ancestrais acessíveis; sem inferir nomes, sem ampliar drive.file, sem alterar pastas. Caminho parcial explícito e ocultado sem sessão/conexão confirmada. Helper Java puro testado por fixture proposta (raiz negada, ciclo, ID incorreto, proprietário divergente, pasta excluída, limite, sessão revogada). CI pendente na criação. Não publicar nem alterar inventário ou serviços.

- Commit funcional: [18f5f67](https://github.com/WelissonS/meu-inventario/commit/18f5f6759f323c07dfe67dbcc7632016d12a92d8). CI 49832543315: in_progress, sem conclusão. A CI de rotação 49831948291 foi confirmada integralmente com sucesso. Sem publicação.

## 16/12/2026 — refinamento da ficha de produto
- Base 18f5f67, dev/v08-native-navigation. Drive: CI 49832543315 confirmou testes de layout/protocolos e Chromium; build debug e assinatura aprovados. Teste físico pendente. Ficha APK: ações diretas Adicionar unidades e Foto do produto em todos os produtos, inclusive sem estoque; código de barras quando informado, lote nas unidades, layout adaptável com alvos de toque de 48px. Mantidos os handlers existentes, edição, histórico, consumo e validações; sem mutação automática. Testes acrescentados. CI pendente; sem publicação, site ou dados reais alterados.

- Commit funcional: [907e25a](https://github.com/WelissonS/meu-inventario/commit/907e25af5ccd9495b20d631bdbfd0d61ad412430). CI 49833115457: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — notificações Android
- Base 907e25a, dev/v08-native-navigation. Ficha: CI 49833115457 concluída com sucesso (testes Node, Chromium, build debug e assinatura). Aceitação física pendente. Notificações APK: verifica JobScheduler persistido e recupera agendamento ausente ao retornar ao app, sem ativar automaticamente nem pedir permissões; apresenta estado agendado/bloqueado/não confirmado. Atalho para configurações nativas de som/permissões, ícone monocromático próprio, preferência de canal Android preservada; registra dia após solicitação aceita e usa mesmo prazo na contagem/mensagem. Testes de contrato e build pendentes; teste real de reinício, som e entrega em aparelho indispensável. Sem acesso externo, alteração de inventário, site ou release.

- Commit funcional: [5a62dc1](https://github.com/WelissonS/meu-inventario/commit/5a62dc15fcfdd5f7f8ccd5b207c96a4e92112465). CI 49834607960: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — retomada da integração do assistente
- Base 5a62dc1. Notificações: CI 49834607960 concluída com sucesso, incluindo build e assinatura debug; teste físico pendente. Assistente APK: constatado bloqueio intencional da origem https://localhost no contrato web app-status/app-chat; gateway exige origem do site e autenticação própria, distinta da sessão bearer do Worker de autenticação Android. Não ampliar CORS nem transportar token. Corrigido fluxo intermediário: cópia nativa explícita de rascunho até 600 caracteres, flag de sensibilidade Android, fallback somente web, uso também no contexto e importação com leitura nativa e revisão. Ocultar conexão direta incompatível e informar página protegida. Nenhuma geração automática, URL contendo conteúdo, uso pago ou deploy. CI e validação física pendentes. Conexão direta definitiva requer contrato autenticado entre serviços, autorização e testes isolados.

- Confirmação após interrupção: commit e9ea31751b5361d3125bfb6e9554222f2c445850 em dev/v08-native-navigation; [CI 49852120400](https://github.com/WelissonS/meu-inventario/actions/runs/49852120400) concluída com sucesso. Testes físicos e distribuição continuam pendentes. Nenhum deploy ou geração de IA efetuado.
