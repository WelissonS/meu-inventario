# Protocolo obrigatório de continuidade — Meu Inventário

Válido para qualquer agente, colaborador ou conversa com acesso autorizado. O repositório é a fonte central; memória e mensagens são evidências auxiliares, nunca pré-requisitos. Respeite as instruções atuais do proprietário e as permissões da conta. Este arquivo não concede acesso nem autorização a operações sensíveis.

## Antes de qualquer tarefa
1. Ler este arquivo e os quatro documentos em [documentacao](documentacao/). Durante a implantação inicial, se não estiverem na main, consultar a branch docs/continuidade e seu PR aberto. Identificar conta/repositório, branch alvo e HEAD atual.
2. Conferir branches, commits recentes (inclusive de outras conversas), PRs, diffs, código relevante e resultados GitHub Actions/status para os SHAs exatos. Conferir ambiente implantado separadamente quando pertinente. Não assumir que o código publicado no GitHub chegou ao dispositivo.
3. Resolver divergências com evidência recente, nunca retornar a uma versão antiga para coincidir com o relatório. Se não conseguir verificar, registrar “não confirmado”, fonte e bloqueio. Nunca inventar sucesso ou funcionalidade.

## Comandos
- **Verifique o status do projeto**: executar a auditoria acima em modo somente leitura, informar situação real de web, APK, infraestrutura, testes, falhas, próximos passos e bloqueios. Não editar arquivos, executar deploy, disparar workflows, consumir API paga ou gravar dados.
- **Continue** / **Continue com o projeto**: mesma auditoria, depois executar de fato o próximo passo do PONTO-DE-CONTINUIDADE.md. Corrigir regressões recentes antes de adicionar recursos. Trabalhar em blocos úteis, com testes proporcionais; não parar apenas para narrar. Se precisar de autorização específica ou teste físico, completar o que for seguro e explicar o bloqueio. Não prometer execução em segundo plano.
- Pedido específico mais recente do proprietário tem prioridade sobre o backlog. Atualizar o ponto de continuidade quando a prioridade mudar.

## Alterações e proteção
- Separar site (main) do APK (ramificações dev/v08*) e do gateway (dev/cloud-readonly-07); não mesclar indiscriminadamente. Usar staging/branch de trabalho que não publique automaticamente. Antes de escrever, reler HEAD e arquivos; usar SHA esperado/fast-forward ou PR revisado. Em conflito, comparar e preservar contribuições. Sem force push, reset destrutivo ou exclusão.
- “Continue” autoriza desenvolvimento ordinário, não publicação, release APK, merge que dispare deploy, alteração de credenciais, contratação, despesas, exclusão, migração real ou gravação no inventário oficial. Solicitar autorização específica para esses atos. Inspecionar triggers de workflows antes de qualquer push, inclusive documentação. Não contornar proteções.
- Nunca colocar segredos, tokens, chaves, e-mails privados, backups reais, identificadores pessoais, dados de inventário ou relatórios privados integrais no repositório público. Usar fixtures fictícias. Não pedir segredos no chat.
- Preservar dados, IDs, lotes, quantidades, validades, consumo, históricos, fotos, preferências e backups. Não limpar navegador, desinstalar PWA oficial ou sobrescrever inventário. Backup verificável, prévia e reversão antes de migração. Atualizar somente campos comerciais selecionados quando lendo links; ausência de dado não apaga informação existente.
- Preservar identidade visual e recursos existentes, testar celular/tablet, claro/escuro e offline quando pertinente. Aproveitar serviços/limitadores existentes, sem fallback pago, novas contratações ou consumo deliberado pago. Não prometer custo zero contínuo.

## Registro obrigatório por mudança significativa
Atualizar os quatro documentos, preferencialmente no mesmo commit do código:
- STATUS-IMPLEMENTADO: estado, evidências por SHA/arquivo/run, testes e limitações.
- PONTO-DE-CONTINUIDADE: último trabalho, branch, SHA verificável (pai ou commit funcional, evitando autorreferência), ação imediata e bloqueios.
- PLANEJAMENTO-IMPLEMENTACOES: requisitos e prioridades, concluídos, pendentes, dependências, critérios de aceite.
- CONTINUIDADE: acrescentar entrada datada com motivo, alterações, decisões, testes (real/simulado), resultados, pendências, referências e autor/branch quando conhecido; não apagar ou reescrever entradas históricas. Corrigir por adendo.
Em branches separadas, registrar os quatro junto à alteração e consolidar na documentação central por commit/PR seguro sem importar código de outra trilha. Não sobrescrever documentação de outro agente. Se a atualização central depender de autorização de merge/publicação, manter PR de documentação identificável e indicar o caminho no encerramento.
Antes de encerrar: conferir readback dos arquivos, diff, HEAD e CI; reportar o que realmente foi feito, testes não executados e próximo passo. A aprovação de CI não substitui teste real. Status somente leitura é exceção à obrigação de gravar.
