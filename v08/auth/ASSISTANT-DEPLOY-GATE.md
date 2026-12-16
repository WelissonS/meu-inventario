# Gate de implantação — assistente Android

- Servidor em uso 0.7-infra.155; fonte extraída em leitura SHA-256 9980077c226e16eb42c111862de8f295d6db32ec997402fb377b14a729b61798.
- Candidato montado em memória em 16/12/2026 pela transformação revisada: SHA-256 f5e1ec5a80f12f1cef3eed8608b4ba38518ef4df43951ff1e4f17bf995ef02cb, 1.375.739 bytes, fetch público preservado, export NativeAssistantGeneration e import do módulo privado presentes. Nenhum arquivo fonte privado salvo ou enviado. Regerar em ambiente privado antes de publicar, conferir hash novamente.
- CI servidores 49872956819 aprovada; CI APK 49872956786 Node, Chromium e build aprovados, JUnit/assinatura pendentes na última consulta. Teste workerd local adicionado em branch separada para não cancelar a CI do APK. Limiter e provedor simulados, D1 local. Não é teste de Cloudflare ativo.

## Sequência após autorização específica
1. Confirmar CI APK/JUnit, workerd e SHA atual. Confirmar acesso à versão anterior e configuração, compatibilidade do bundle e preservação de bindings, Access e agendamentos. Sem segredos no Git.
2. Preparar candidato gateway com módulo privado; instalar primeiro com flag nativa 0. Não substituir o Worker pelo módulo parcial. Conferir login e rotas web sem geração.
3. Preparar auth Worker com binding exclusivo V08_NATIVE_ASSISTANT_GATEWAY para NativeAssistantGeneration, flag 0. Conferir auth e bloqueio de status/chat. Não abrir Access ou publicar APK.
4. Após revisão, obter autorização de ativação e teste real gratuito. Verificar quota efetiva e preço zero antes de enviar uma única mensagem fictícia, sem inventário. Ativar apenas sob confirmação e registrar consumo; não repetir automaticamente em caso incerto. Se falhar, desativar flags e reverter versão/configuração conforme necessário.
5. Publicação de APK e teste no aparelho são etapa autorizada separada. Gate Android permanece false neste commit.

Nenhum passo de implantação foi executado.

## 16/12 — correção da fixture e resultado Android
CI Android 49872956786 e servidores 49872956819 concluídas com sucesso (APK, JUnit HTTPS loopback e assinatura incluídos). Primeira CI workerd 49873607526 compilou os bundles, mas falhou antes das requisições: D1 exec rejeitou linha de comentário do schema.sql. Corrigido setup local para executar somente quatro CREATE existentes individualmente, sem mudar schema de produção; acrescentado teste de esgotamento real do contador técnico D1 e ausência de nova reserva de IA. Nova CI pendente. Não houve deploy, ativação ou geração real.
Critério de aceite permanece: CI workerd deve concluir com sucesso antes de qualquer implantação autorizada. O teste é local; não atesta configuração de bindings publicados. A primeira conversa real continua bloqueada.
