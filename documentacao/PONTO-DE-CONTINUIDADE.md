# Ponto de continuidade — 16/12/2026

## Onde estamos
Última tarefa: formalizar continuidade permanente no GitHub, sem nova publicação funcional. Documentação preparada em docs/continuidade, baseada no main a6c29d03e28fd60a83adcdff04d0358d51a5134e; integração à main autorizada expressamente pelo proprietário em 16/12/2026 via PR #1. Antes de qualquer ação, verificar HEAD e estado do PR.

## Próxima ação concreta (prioridade)
1. Verificar status da entrega da galeria web no GitHub Pages (código main já contém a função; entrega não confirmada). Comparar index.html servido com blob funcional d5aa97993756a3161c7b9d09c9889d20c8101308 ou marcadores mountGallery07/editLinkReview07. Não disparar publicação. Se ainda indisponível, diagnosticar deploy/cache sem limpar dados. Pedir teste físico somente se necessário: link real de produto, cadastrar/editar, fotos, manter capa, confirmar dados protegidos.
2. Se falhar, corrigir em branch isolada e executar site-gallery-test.mjs com Chromium e fixtures, acrescentando regressão pertinente. Confirmar que fotos selecionadas e dados realmente persistem; não promover sem autorização específica. Se web estiver ok, registrar resultado e seguir APK.
3. APK: conferir dev/v08-apk-drive-handoff (66c9759, build 0.8.103) e staging dev/v08-safe-dialogs/dev/v08-native-navigation (d7428c0, CI 58/58). Não publicar staging nem disparar workflow que distribui APK sem autorização. Validar e corrigir problemas reais: ditado/microfone, fotos remotas, caminho Drive, notificações e ficha de produto; priorizar falhas antes de novas funções. Reaproveitar staging, não perder commits de outras conversas.
4. Após estabilidade e autorização específica: validar backup web → importação APK em cópia fictícia; depois planejar migração real com backup completo, revisão e reversão. Não transferir credenciais. O proprietário pretende organizar fichas no site antes de exportar.

## Bloqueios
- Autorização do PR #1 é específica para documentação; não abrange novas publicações funcionais. O código e releases não foram alterados nesta etapa.
- Aceitação física das últimas mudanças e dados reais não confirmada; nenhuma ação do proprietário necessária para auditoria somente leitura.
- Não há permissão implícita para despesas, novos serviços, alterações de credenciais, migração/exclusão de dados ou publicações.
- Para retomar: leia AGENTS.md, STATUS-IMPLEMENTADO.md, PLANEJAMENTO-IMPLEMENTACOES.md e CONTINUIDADE.md; reconcilie todos com HEAD e CI atuais.

## Confirmação de integração
PR #1 concluído em 6188eff94eb871743eca778d759cfb8704e81f7d; seis arquivos conferidos na main. Próxima ação funcional: passo 1 acima (verificar entrega da galeria web), sem nova publicação não autorizada.

## 16/12/2026 — prioridade alterada pelo proprietário (prevalece sobre a ordem anterior)
- Foco exclusivo no APK por ora; deixar galeria/site para depois, sem perder a implementação web existente.
- Retomada em dev/v08-native-navigation a partir de d7428c055c4685b5af55af44327d29ca6881855d; correção candidata de ditado e testes. Conferir HEAD e CI de Layout integration verification; corrigir falhas antes de avançar. Próximo passo: validar ditado real em tablet/celular após autorização de distribuição; em paralelo, corrigir rotação de foto remota e caminho Drive na staging, sem publicar.
- Não alterar site, branch de distribuição ou inventário real. Não considerar o problema de microfone resolvido antes da confirmação física. Nenhuma autorização nova de release.

- Referência funcional: [57b69c5](https://github.com/WelissonS/meu-inventario/commit/57b69c5e734fb1fdd9def03db6547932303e60b0). Readback da branch confirmou commit e oito arquivos; [CI 49829472349](undefined): in_progress, sem conclusão. Sem teste em aparelho. A documentação central é proposta separada, sem importar código Android à main.

## 16/12/2026 — avanço da trilha Android
- Ditado: [CI 49829472349](https://github.com/WelissonS/meu-inventario/actions/runs/49829472349) concluído com sucesso (testes, Chromium e APK debug); aceitação física pendente.
- Rotação APK: imagens locais e HTTPS legíveis por CORS, sem proxy ou credenciais, JPEG em fundo branco e até 600px, limite de espera 12s; erro mantém foto original. Cadastro usa rascunho; ficha existente ganha prévia, desfazer e salvamento explícito, com verificação de identidade/fotos antes de aplicar. URLs bloqueadas exigem escolher a imagem pela galeria; não garante acesso a todas as lojas. Conferir CI do HEAD dev/v08-native-navigation; corrigir regressões antes de avançar. Após aprovação, retomar caminho Drive; teste físico de ditado e rotação somente após autorização de distribuição. Site segue adiado.

- Commit funcional: [fd69eb7](https://github.com/WelissonS/meu-inventario/commit/fd69eb771e77844beb7b3c48de0775d71eae5e5e). CI 49831487758: in_progress, sem conclusão. Sem publicação ou teste físico.

## 16/12/2026 — correção de regressão antes do Drive
- CI 49831487758: 60 testes Node aprovados, 0 falhas; geometria em cinco tamanhos, claro/escuro aprovada. Teste Chromium de CORS negado expirou na linha 133; build APK pulado. A hipótese é que a interceptação Playwright pode entregar resposta sem impor CORS real; não tratar como causa comprovada.
- Teste substituído por dois servidores HTTPS loopback em portas distintas, certificado temporário e PNG gerado pelo navegador; origem autorizada explicitamente, origem negada sem cabeçalho CORS; sem acesso a lojas externas. Verifica rotação real e preservação da origem em caso de bloqueio. Código funcional não alterado nesta correção de harness. Base fd69eb7. Verificar nova CI do HEAD, corrigir eventual regressão, depois retomar caminho Drive. Não publicar.

- Commit de correção do teste: [4c7a9bd](https://github.com/WelissonS/meu-inventario/commit/4c7a9bd15d23ce2d13483c9666035197b0b6c963). CI 49831948291: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — continuidade após rotação
- Rotação: CI 49831948291 confirmou testes Node e Chromium, incluindo CORS autorizado/negado real e cinco resoluções. Build debug e verificação de assinatura concluídos com sucesso. Teste físico pendente.
- Drive: separada a identificação da raiz da travessia de ancestrais acessíveis; sem inferir nomes, sem ampliar drive.file, sem alterar pastas. Caminho parcial explícito e ocultado sem sessão/conexão confirmada. Helper Java puro testado por fixture proposta (raiz negada, ciclo, ID incorreto, proprietário divergente, pasta excluída, limite, sessão revogada). Base 4c7a9bd, branch dev/v08-native-navigation. Conferir CI do novo HEAD, corrigir falhas, depois refinar ficha de produto e notificações. Teste físico de ditado/fotos/Drive e release dependem de autorização; site adiado.

- Commit funcional: [18f5f67](https://github.com/WelissonS/meu-inventario/commit/18f5f6759f323c07dfe67dbcc7632016d12a92d8). CI 49832543315: in_progress, sem conclusão. A CI de rotação 49831948291 foi confirmada integralmente com sucesso. Sem publicação.

## 16/12/2026 — refinamento da ficha
- Drive: CI 49832543315 confirmou testes de layout/protocolos e Chromium; build debug e assinatura aprovados. Teste físico pendente.
- Ficha APK: ações diretas Adicionar unidades e Foto do produto em todos os produtos, inclusive sem estoque; código de barras quando informado, lote nas unidades, layout adaptável com alvos de toque de 48px. Mantidos os handlers existentes, edição, histórico, consumo e validações; sem mutação automática. Base 18f5f67, dev/v08-native-navigation. Verificar CI do novo HEAD e corrigir falhas; depois melhorar notificações. Teste físico e release pendentes. Site adiado.

- Commit funcional: [907e25a](https://github.com/WelissonS/meu-inventario/commit/907e25af5ccd9495b20d631bdbfd0d61ad412430). CI 49833115457: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — melhoria das notificações
- Ficha: CI 49833115457 concluída com sucesso (testes Node, Chromium, build debug e assinatura). Aceitação física pendente.
- Notificações APK: verifica JobScheduler persistido e recupera agendamento ausente ao retornar ao app, sem ativar automaticamente nem pedir permissões; apresenta estado agendado/bloqueado/não confirmado. Atalho para configurações nativas de som/permissões, ícone monocromático próprio, preferência de canal Android preservada; registra dia após solicitação aceita e usa mesmo prazo na contagem/mensagem. Testes de contrato e build pendentes; teste real de reinício, som e entrega em aparelho indispensável. Base 907e25a, dev/v08-native-navigation. Verificar CI; corrigir regressões. Próximo: revisar integração de IA no APK (sessão autenticada e fluxo gratuito), sem chamadas pagas, publicação ou dados reais. Agrupar correções para teste físico após autorização de distribuição. Site adiado.

- Commit funcional: [5a62dc1](https://github.com/WelissonS/meu-inventario/commit/5a62dc15fcfdd5f7f8ccd5b207c96a4e92112465). CI 49834607960: in_progress, sem conclusão. Sem publicação.

## 16/12/2026 — continuidade do assistente Android
- Notificações: CI 49834607960 concluída com sucesso, incluindo build e assinatura debug; teste físico pendente.
- Assistente APK: constatado bloqueio intencional da origem https://localhost no contrato web app-status/app-chat; gateway exige origem do site e autenticação própria, distinta da sessão bearer do Worker de autenticação Android. Não ampliar CORS nem transportar token. Corrigido fluxo intermediário: cópia nativa explícita de rascunho até 600 caracteres, flag de sensibilidade Android, fallback somente web, uso também no contexto e importação com leitura nativa e revisão. Ocultar conexão direta incompatível e informar página protegida. Nenhuma geração automática, URL contendo conteúdo, uso pago ou deploy. CI e validação física pendentes. Conexão direta definitiva requer contrato autenticado entre serviços, autorização e testes isolados. Base 5a62dc1 em dev/v08-native-navigation. Próximo: validar CI; desenhar autenticação nativa de assistência sem expor tokens e testar integração em ambiente isolado; revisar sincronização. Site adiado.

- Confirmação após interrupção: commit e9ea31751b5361d3125bfb6e9554222f2c445850 em dev/v08-native-navigation; [CI 49852120400](https://github.com/WelissonS/meu-inventario/actions/runs/49852120400) concluída com sucesso. Testes físicos e distribuição continuam pendentes. Nenhum deploy ou geração de IA efetuado.

- Próxima etapa pequena: especificar contrato de autenticação nativa de assistência entre os serviços, sem expor credenciais à WebView, sem ampliar CORS e sem publicar. Depois implementar teste isolado do contrato com dados fictícios.
