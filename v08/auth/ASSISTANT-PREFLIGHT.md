# Preparação de implantação — assistente Android (não autorizada ainda)

Evidências: CI Android 49870106073 (Node, Chromium, APK, JUnit, assinatura); CI servidores 49870597739 (testes de comunicação simulada e configuração). Os testes não exercitam o gateway ativo.

## Artefatos de pré-validação
O workflow native-assistant-config-verification compila dois módulos ESM com dependências diretas fixadas, confere os exports, sintaxe e SHA-256, e disponibiliza o artefato para inspeção. Não publica no Cloudflare. O arquivo auth-worker.mjs preserva o fetch original e exporta NativeAssistantSession. O arquivo gateway-module.mjs **não é um Worker autônomo**: exporta createNativeAssistantEdge; precisa da composição com o núcleo medido do gateway existente. O JSON é apenas contrato, não configuração executável. Não contém segredos.

## Condições para revisão antes de implantar
1. Confirmar versão, hash, configuração e regras de Access dos Workers existentes, sem registrar segredos. Obter o código completo atual do gateway: dev/cloud-readonly-07 contém módulos e receitas, não o Worker ativo completo. Não substituir o gateway pelo módulo parcial.
2. Preparar integração nas duas rotas nativas exatas, preservando todas as rotas web e as verificações de identidade web. O método createNativeAssistantEdge recebe o núcleo adaptado pelo adaptMeteredAssistantCore07 e as mesmas funções e SQL de reserva usadas no gateway atual. Não falsificar Origin. Não reduzir Access para outras rotas.
3. Confirmar binding RPC nomeado NativeAssistantSession, origem HTTPS exata, limitador de borda e proprietário consistente. O RPC limita a verificação usando a tabela técnica existente; não criar outro banco/contador de geração nem executar migração. Conferir o efeito sobre a franquia de status.
4. Validar isolamento de cookies/credenciais e requisições HTTP do Android; manter NATIVE_ASSISTANT_RELEASED false. Testar integração isolada com respostas fictícias e falhas de sessão/limite antes de propor ativação.
5. Solicitar autorização específica para qualquer implantação nos Workers existentes e depois para ativação/teste gratuito real. Preservar versões anteriores e configuração, manter flags 0 inicialmente; verificar regressão de login, rotas web, limites e isolamento antes de ativar. Sem fallback pago, dados reais, novas contratações ou alteração do inventário. Reversão por versão/configuração anterior não reverte dados.

Bloqueios: código completo do gateway ativo não disponível nesta ramificação; montagem no gateway e isolamento HTTP real ainda não verificados. A aprovação do pacote não é aprovação para deploy.
